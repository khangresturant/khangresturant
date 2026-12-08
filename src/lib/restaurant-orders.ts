"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { usesLocalDatabase } from "@/lib/config";
import {
  computeInvoiceIngredientCost,
  computeLineUnitCogsMap,
  deductStockForInvoiceLines,
  enrichInvoiceCostLinesWithSizeNames,
  invoiceLineCostKey,
  isRestaurantInvoiceCostFrozen,
  restoreStockForInvoiceLines,
  roundMoney,
  validateKitchenStockForInvoiceLines,
  type InvoiceLineForCost,
} from "@/lib/restaurant-recipe-cost";
import { isSupabaseMissingColumnError } from "@/lib/restaurant-ops";
import { dispatchFullBillKitchenTicket } from "@/lib/restaurant-kitchen";
import { isFlame9Brand } from "@/lib/deployment/flame9-brand";
import { ensureRestaurantWarehouses } from "@/lib/warehouse/ingredient-warehouse";

/** Matches src/views/fast_food_order_view.py order lifecycle */
export type RestaurantOrderStatus =
  | "pending"
  | "preparing"
  | "ready"
  | "delivered"
  | "bill_printed"
  | "settled"
  | "cancelled";

export type RestaurantPaymentStatus = "pending" | "paid" | "partial" | "unpaid" | "cancelled";

export type RestaurantServiceType = "dining" | "takeaway" | "delivery";

export const RESTAURANT_ORDER_STATUS_LABELS: Record<
  RestaurantOrderStatus,
  { en: string; ur: string; color: string }
> = {
  pending: { en: "Pending", ur: "زیر التوا", color: "bg-slate-100 text-slate-700 border-slate-200" },
  preparing: { en: "Preparing", ur: "تیاری", color: "bg-amber-50 text-amber-800 border-amber-200" },
  ready: { en: "Ready", ur: "تیار", color: "bg-orange-50 text-orange-800 border-orange-200" },
  delivered: { en: "Served", ur: "سرو", color: "bg-violet-50 text-violet-800 border-violet-200" },
  bill_printed: { en: "Bill Printed", ur: "بل پرنٹ", color: "bg-blue-50 text-blue-800 border-blue-200" },
  settled: { en: "Completed", ur: "مکمل", color: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  cancelled: { en: "Cancelled", ur: "منسوخ", color: "bg-red-50 text-red-800 border-red-200" },
};

export const PAYMENT_STATUS_LABELS: Record<string, { en: string; ur: string; color: string }> = {
  pending: { en: "Unpaid", ur: "ادائیگی باقی", color: "bg-amber-50 text-amber-800" },
  paid: { en: "Paid", ur: "ادا شدہ", color: "bg-emerald-50 text-emerald-800" },
  partial: { en: "Partial", ur: "جزوی", color: "bg-blue-50 text-blue-800" },
  unpaid: { en: "Credit", ur: "ادھار", color: "bg-violet-50 text-violet-800" },
  cancelled: { en: "Cancelled", ur: "منسوخ", color: "bg-red-50 text-red-800" },
};

export const RESTAURANT_SERVICE_LABELS: Record<RestaurantServiceType, { en: string; ur: string }> = {
  dining: { en: "Dine-In", ur: "ڈائن ان" },
  takeaway: { en: "Takeaway", ur: "ٹیک اوے" },
  delivery: { en: "Delivery", ur: "ڈیلیوری" },
};

export const ACTIVE_ORDER_STATUSES: RestaurantOrderStatus[] = [
  "pending",
  "preparing",
  "ready",
  "delivered",
  "bill_printed",
];

const ORDER_STATUS_RANK: Record<RestaurantOrderStatus, number> = {
  cancelled: -1,
  pending: 0,
  preparing: 1,
  ready: 2,
  delivered: 3,
  bill_printed: 4,
  settled: 5,
};

function assertManualRestaurantStatusChange(
  current: RestaurantOrderStatus | null,
  next: RestaurantOrderStatus
): void {
  if (next === "settled" || next === "cancelled") {
    throw new Error("Use Settle or Cancel for this action.");
  }
  const toRank = ORDER_STATUS_RANK[next] ?? 0;
  if (current === "ready" && toRank < ORDER_STATUS_RANK.ready) {
    throw new Error("Cannot move an order back before Ready once it is ready.");
  }
  if (
    (current === "delivered" || current === "bill_printed") &&
    toRank < ORDER_STATUS_RANK.delivered
  ) {
    throw new Error("Cannot revert status after the guest bill stage.");
  }
}

async function ensureKitchenTicketForSettlement(
  supabase: SupabaseClient,
  params: {
    shopId: string;
    invoiceId: string;
    tableId: string | null;
    waiterId: string | null;
    items: {
      product_id: string;
      quantity: number;
    }[];
  }
): Promise<void> {
  const { data: kitchenTickets } = await supabase
    .from("kitchen_orders")
    .select("id")
    .eq("invoice_id", params.invoiceId)
    .not("status", "eq", "voided");

  if (kitchenTickets?.length) return;
  if (!params.items.length) return;

  try {
    await dispatchFullBillKitchenTicket(supabase, {
      shopId: params.shopId,
      invoiceId: params.invoiceId,
      tableId: params.tableId,
      waiterId: params.waiterId,
    });
  } catch (err) {
    /** Billing desk settle must not fail if KOT queue is empty / schema mismatch. */
    console.warn(
      "[settle] kitchen ticket skipped:",
      err instanceof Error ? err.message : err
    );
  }
}

export const ORDER_STATUS_FLOW: RestaurantOrderStatus[] = [
  "pending",
  "preparing",
  "ready",
  "delivered",
  "bill_printed",
  "settled",
];

export function getPaymentStatus(invoice: {
  status: string;
  restaurant_order_status?: string | null;
}): RestaurantPaymentStatus {
  if (invoice.restaurant_order_status === "cancelled" || invoice.status === "cancelled") return "cancelled";
  if (invoice.status === "paid") return "paid";
  if (invoice.status === "partial") return "partial";
  if (invoice.status === "unpaid") return "unpaid";
  return "pending";
}

export function canPrintGuestBill(status: RestaurantOrderStatus | null | undefined): boolean {
  if (!status || status === "cancelled" || status === "settled" || status === "bill_printed") return false;
  return ["pending", "preparing", "ready", "delivered"].includes(status);
}

/** Billing desk may settle any active draft order (no guest-bill-print prerequisite). */
export function canSettleOrder(status: RestaurantOrderStatus | null | undefined): boolean {
  if (status === "cancelled" || status === "settled") return false;
  if (!status) return true;
  return (
    status === "pending" ||
    status === "preparing" ||
    status === "ready" ||
    status === "delivered" ||
    status === "bill_printed"
  );
}

/** After guest bill is printed, item/qty edits belong on Restaurant Billing Desk (version history). */
export function requiresBillingDeskForItemEdits(
  status: RestaurantOrderStatus | null | undefined
): boolean {
  return status === "bill_printed" || status === "ready" || status === "delivered";
}

/** Order History: mark paid when kitchen is done (ready) or guest bill printed. */
export function canMarkPaidInHistory(
  orderStatus: RestaurantOrderStatus | null | undefined,
  invoiceStatus: string
): boolean {
  if (invoiceStatus !== "draft") return false;
  if (!orderStatus || orderStatus === "cancelled" || orderStatus === "settled") return false;
  return canSettleOrder(orderStatus);
}

/**
 * POSRESTURANT cancel rules:
 * - unpaid pending (kitchen not started) → restore stock, zero cost
 * - unpaid ready / bill printed → keep cost as loss
 * - preparing / paid / settled → not allowed
 */
export function canCancelRestaurantOrder(opts: {
  orderStatus: RestaurantOrderStatus | null | undefined;
  invoiceStatus: string;
}): { allowed: boolean; phase: "before_prep" | "after_ready" | null; reason?: string } {
  if (opts.invoiceStatus === "paid" || opts.invoiceStatus === "partial") {
    return { allowed: false, phase: null, reason: "Paid orders cannot be cancelled." };
  }
  const st = opts.orderStatus;
  if (!st || st === "cancelled" || st === "settled") {
    return { allowed: false, phase: null, reason: "This order cannot be cancelled." };
  }
  if (st === "pending") {
    return { allowed: true, phase: "before_prep" };
  }
  if (st === "ready" || st === "bill_printed") {
    return { allowed: true, phase: "after_ready" };
  }
  return {
    allowed: false,
    phase: null,
    reason: "Cancel only when pending (not started) or ready (unpaid).",
  };
}

/** Daily order number like Python: YYMMDD-001 */
export async function generateDailyOrderNumber(
  supabase: SupabaseClient,
  shopId: string
): Promise<string> {
  const today = new Date();
  const prefix = `${String(today.getFullYear()).slice(2)}${String(today.getMonth() + 1).padStart(2, "0")}${String(today.getDate()).padStart(2, "0")}`;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString();
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).toISOString();

  const { count } = await supabase
    .from("invoices")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shopId)
    .not("service_type", "is", null)
    .gte("created_at", start)
    .lt("created_at", end);

  const seq = ((count || 0) + 1).toString().padStart(3, "0");
  return `${prefix}-${seq}`;
}

/** Map legacy status values to new ones */
export function normalizeOrderStatus(raw: string | null | undefined): RestaurantOrderStatus | null {
  if (!raw) return null;
  const map: Record<string, RestaurantOrderStatus> = {
    open: "pending",
    in_kitchen: "preparing",
    ready_to_bill: "delivered",
    pending: "pending",
    preparing: "preparing",
    ready: "ready",
    delivered: "delivered",
    bill_printed: "bill_printed",
    settled: "settled",
    cancelled: "cancelled",
  };
  return map[raw] || (raw as RestaurantOrderStatus);
}

type KitchenTicketStatus = "cooking" | "ready" | "served" | "voided";

/** Map order history status → kitchen_orders.status (KDS / KOT queue). */
export function restaurantStatusToKitchenStatus(
  orderStatus: RestaurantOrderStatus
): KitchenTicketStatus | null {
  switch (orderStatus) {
    case "pending":
    case "preparing":
      return "cooking";
    case "ready":
      return "ready";
    case "delivered":
    case "bill_printed":
    case "settled":
      return "served";
    case "cancelled":
      return "voided";
    default:
      return null;
  }
}

/** Keep kitchen panel in sync when status changes from Order History (or POS). */
export async function syncKitchenOrdersForRestaurantStatus(
  supabase: SupabaseClient,
  invoiceId: string,
  orderStatus: RestaurantOrderStatus
): Promise<void> {
  const kitchenStatus = restaurantStatusToKitchenStatus(orderStatus);
  if (!kitchenStatus) return;

  let query = supabase
    .from("kitchen_orders")
    .update({ status: kitchenStatus })
    .eq("invoice_id", invoiceId);

  if (kitchenStatus !== "voided") {
    query = query.not("status", "eq", "voided");
  }

  const { error } = await query;
  if (error) throw error;
}

/** PostgREST-safe invoice line insert (legacy DBs may lack optional columns). */
export async function insertInvoiceItemsResilient(
  supabase: SupabaseClient,
  rows: Record<string, unknown>[]
): Promise<void> {
  if (!rows.length) return;
  let body: Record<string, unknown>[] = rows.map((r) => ({ ...r }));
  const optionalCols = [
    "purchase_price",
    "menu_size_id",
    "packing_name",
    "custom_name",
    "subtotal",
  ] as const;

  const maxPasses = optionalCols.length + 3;
  for (let pass = 0; pass <= maxPasses; pass++) {
    const { error } = await supabase.from("invoice_items").insert(body);
    if (!error) return;
    const errMsg = error.message || "";
    if (/too long|22001|value too long/i.test(errMsg)) {
      let changed = false;
      body = body.map((row) => {
        const pack = String(row.packing_name || "");
        const custom = String(row.custom_name || "");
        if (pack.includes("DEAL_ID:") || custom.includes("DEAL_ID:")) {
          const full = custom.includes("DEAL_ID:") ? custom : pack;
          const dealId = full.match(/DEAL_ID:([^|]+)/)?.[1]?.trim() || "";
          changed = true;
          return {
            ...row,
            packing_name: dealId ? `DEAL_ID:${dealId}` : pack.slice(0, 240),
            custom_name: full,
          };
        }
        if (pack.length > 240) {
          changed = true;
          return { ...row, packing_name: pack.slice(0, 240) };
        }
        return row;
      });
      if (changed) continue;
    }
    const missing = optionalCols.find((col) =>
      isSupabaseMissingColumnError(errMsg, col)
    );
    if (!missing) throw error;
    body = body.map((row) => {
      const next = { ...row };
      delete next[missing];
      return next;
    });
  }
  throw new Error("Failed to save invoice lines");
}

const DRAFT_INVOICE_OPTIONAL_COLUMNS = [
  "register_session_id",
  "rider_id",
  "waiter_id",
  "delivery_fee",
  "additional_charges",
  "special_instructions",
  "customer_address",
  "customer_phone",
  "customer_name",
  "discount_percentage",
  "tax_rate",
  "restaurant_order_status",
  "order_number",
  "service_type",
  "table_id",
] as const;

export async function insertRestaurantDraftInvoiceResilient(
  supabase: SupabaseClient,
  payload: Record<string, unknown>
): Promise<{ id: string }> {
  let body: Record<string, unknown> = { ...payload, status: payload.status ?? "draft" };

  for (let pass = 0; pass <= DRAFT_INVOICE_OPTIONAL_COLUMNS.length + 1; pass++) {
    const { data, error } = await supabase
      .from("invoices")
      .insert(body)
      .select("id")
      .single();
    if (!error && data?.id) return { id: String(data.id) };

    const errMsg = error?.message || "Failed to create draft invoice";
    if (
      body.register_session_id &&
      /register_sessions|foreign key.*register/i.test(errMsg)
    ) {
      body = { ...body, register_session_id: null };
      continue;
    }
    const missing = DRAFT_INVOICE_OPTIONAL_COLUMNS.find((col) =>
      isSupabaseMissingColumnError(errMsg, col)
    );
    if (missing) {
      const next = { ...body };
      delete next[missing];
      body = next;
      continue;
    }
    throw new Error(errMsg);
  }
  throw new Error("Failed to create draft invoice");
}

async function replaceInvoiceItemsForSettlement(
  supabase: SupabaseClient,
  invoiceId: string,
  items: SettleRestaurantOrderInput["items"],
  lineCogsMap?: Record<string, number | null>
): Promise<void> {
  await supabase.from("invoice_items").delete().eq("invoice_id", invoiceId);
  if (!items.length) return;

  const rows = items.map((item) => {
    const costKey = invoiceLineCostKey({
      product_id: item.product_id,
      quantity: item.quantity,
      menu_size_id: item.menu_size_id,
      packing_name: item.packing_name || item.menu_size_name,
    });
    const unitCogs = lineCogsMap?.[costKey] ?? null;
    return {
      invoice_id: invoiceId,
      product_id: item.product_id,
      quantity: item.quantity,
      unit_price: item.unit_price,
      subtotal: item.unit_price * item.quantity,
      packing_name: item.packing_name || item.menu_size_name || null,
      menu_size_id: item.menu_size_id || null,
      ...(unitCogs != null ? { purchase_price: unitCogs } : {}),
    };
  });
  await insertInvoiceItemsResilient(supabase, rows);
}

export async function syncRestaurantOrderStatus(
  supabase: SupabaseClient,
  invoiceId: string
): Promise<RestaurantOrderStatus | null> {
  const { data: invoice } = await supabase
    .from("invoices")
    .select("restaurant_order_status, status")
    .eq("id", invoiceId)
    .maybeSingle();

  if (!invoice) return null;

  const current = normalizeOrderStatus(invoice.restaurant_order_status);
  if (current === "bill_printed" || current === "settled" || current === "cancelled") {
    return current;
  }
  if (invoice.status !== "draft") {
    return "settled";
  }

  const { data: kots } = await supabase
    .from("kitchen_orders")
    .select("status")
    .eq("invoice_id", invoiceId)
    .not("status", "eq", "voided");

  if (!kots || kots.length === 0) {
    return current || "pending";
  }

  const statuses = kots.map((k) => k.status);
  let next: RestaurantOrderStatus;

  if (statuses.every((s) => s === "served")) {
    next = "delivered";
  } else if (statuses.some((s) => s === "ready") && !statuses.some((s) => s === "cooking")) {
    next = "ready";
  } else if (current === "pending") {
    next = "pending";
  } else if (statuses.some((s) => s === "cooking")) {
    next = current === "preparing" ? "preparing" : current || "pending";
  } else {
    next = current || "pending";
  }

  if (next !== current) {
    await supabase.from("invoices").update({ restaurant_order_status: next }).eq("id", invoiceId);
  }

  return next;
}

export async function updateOrderStatus(
  supabase: SupabaseClient,
  invoiceId: string,
  newStatus: RestaurantOrderStatus
): Promise<void> {
  const { data: invoice, error: invErr } = await supabase
    .from("invoices")
    .select("restaurant_order_status, status, shop_id, table_id, waiter_id")
    .eq("id", invoiceId)
    .maybeSingle();
  if (invErr) throw invErr;
  if (!invoice) throw new Error("Order not found.");
  if (invoice.status !== "draft") {
    throw new Error("Only open (unpaid) orders can change kitchen status.");
  }

  const current = normalizeOrderStatus(invoice.restaurant_order_status);
  if (current === "settled" || current === "cancelled") {
    throw new Error("This order is already closed.");
  }

  assertManualRestaurantStatusChange(current, newStatus);

  const kitchenMapped = restaurantStatusToKitchenStatus(newStatus);
  const { data: kots } = await supabase
    .from("kitchen_orders")
    .select("id")
    .eq("invoice_id", invoiceId)
    .not("status", "eq", "voided");

  const needsKitchenTicket = kitchenMapped !== null && newStatus !== "pending";
  if (needsKitchenTicket && (!kots || kots.length === 0)) {
    const { data: items } = await supabase
      .from("invoice_items")
      .select("product_id, quantity")
      .eq("invoice_id", invoiceId);
    if (!items?.length) {
      throw new Error("Add items to the bill before changing kitchen status.");
    }
    await dispatchFullBillKitchenTicket(supabase, {
      shopId: invoice.shop_id,
      invoiceId,
      tableId: invoice.table_id,
      waiterId: invoice.waiter_id,
    });
  }

  await supabase
    .from("invoices")
    .update({ restaurant_order_status: newStatus })
    .eq("id", invoiceId);

  if (kitchenMapped) {
    await syncKitchenOrdersForRestaurantStatus(supabase, invoiceId, newStatus);
  }
}

export async function startOrderPreparation(
  supabase: SupabaseClient,
  invoiceId: string
): Promise<void> {
  await supabase
    .from("invoices")
    .update({ restaurant_order_status: "preparing" })
    .eq("id", invoiceId);
  await syncKitchenOrdersForRestaurantStatus(supabase, invoiceId, "preparing");
}

export function invoiceLinesForCost(
  items: {
    product_id: string;
    quantity: number;
    menu_size_id?: string | null;
    menu_size_name?: string | null;
    packing_name?: string | null;
    custom_name?: string | null;
  }[]
): InvoiceLineForCost[] {
  return items.map((item) => {
    const custom = (item.custom_name || "").trim();
    const pack = (item.packing_name || "").trim();
    const dealMeta =
      custom.includes("DEAL_ID:") ? custom : pack.includes("DEAL_ID:") ? pack : pack;
    return {
      product_id: item.product_id,
      quantity: item.quantity,
      menu_size_id: item.menu_size_id,
      menu_size_name: item.menu_size_name,
      packing_name: dealMeta,
    };
  });
}

/** Draft/KOT/edit: refresh estimated recipe COGS only — never moves kitchen stock. */
export async function applyRestaurantOrderCostAndStock(
  supabase: SupabaseClient,
  invoiceId: string,
  lines: InvoiceLineForCost[],
  netTotal: number
): Promise<{ cost: number; profit: number }> {
  const { data: invMeta } = await supabase
    .from("invoices")
    .select("status, restaurant_order_status, cost_amount, total_amount, shop_id")
    .eq("id", invoiceId)
    .maybeSingle();

  if (invMeta && isRestaurantInvoiceCostFrozen(invMeta)) {
    const frozenCost = Number(invMeta.cost_amount || 0);
    const billTotal = Number(invMeta.total_amount ?? netTotal);
    return { cost: frozenCost, profit: roundMoney(billTotal - frozenCost) };
  }

  const cost = await computeInvoiceIngredientCost(supabase, lines);
  const profit = roundMoney(netTotal - cost);

  const payload: Record<string, unknown> = {
    cost_amount: cost,
    profit_amount: profit,
  };
  const { error } = await supabase.from("invoices").update(payload).eq("id", invoiceId);
  if (error && isSupabaseMissingColumnError(error.message, "stock_deducted")) {
    await supabase
      .from("invoices")
      .update({ cost_amount: cost, profit_amount: profit })
      .eq("id", invoiceId);
  } else if (error && isSupabaseMissingColumnError(error.message, "cost_amount")) {
    /* local/legacy schema without cost columns */
  } else if (error) {
    throw error;
  }

  return { cost, profit };
}

export async function markBillPrinted(
  supabase: SupabaseClient,
  invoiceId: string
): Promise<void> {
  await supabase
    .from("invoices")
    .update({
      restaurant_order_status: "bill_printed",
      bill_printed_at: new Date().toISOString(),
    })
    .eq("id", invoiceId);
  await syncKitchenOrdersForRestaurantStatus(supabase, invoiceId, "bill_printed");
}

export async function markOrderSettled(
  supabase: SupabaseClient,
  invoiceId: string
): Promise<void> {
  await supabase
    .from("invoices")
    .update({ restaurant_order_status: "settled" })
    .eq("id", invoiceId);
  await syncKitchenOrdersForRestaurantStatus(supabase, invoiceId, "settled");
}

const INVOICE_PATCH_OPTIONAL_COLUMNS = [
  "stock_deducted",
  "profit_amount",
  "cost_amount",
  "waiter_id",
  "rider_id",
  "account_id",
  "register_session_id",
  "payment_mode",
  "restaurant_order_status",
] as const;

async function updateInvoiceResilient(
  supabase: SupabaseClient,
  invoiceId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const body: Record<string, unknown> = { ...payload };
  for (let pass = 0; pass <= INVOICE_PATCH_OPTIONAL_COLUMNS.length; pass++) {
    const { error } = await supabase.from("invoices").update(body).eq("id", invoiceId);
    if (!error) return;
    const missing = INVOICE_PATCH_OPTIONAL_COLUMNS.find((col) =>
      isSupabaseMissingColumnError(error.message, col)
    );
    if (!missing) throw error;
    delete body[missing];
  }
}

export type SettleRestaurantOrderStockFollowUp = {
  costLines: InvoiceLineForCost[];
  linesToRestore: InvoiceLineForCost[];
  allowNegativeStock: boolean;
};

export type SettleRestaurantOrderResult = {
  stockFollowUp?: SettleRestaurantOrderStockFollowUp;
};

/** Kitchen stock moves only on settle — run after payment when UI uses deferKitchenStock. */
export async function applyRestaurantSettlementStock(
  supabase: SupabaseClient,
  shopId: string,
  invoiceId: string,
  followUp: SettleRestaurantOrderStockFollowUp
): Promise<void> {
  const costLines = await enrichInvoiceCostLinesWithSizeNames(
    supabase,
    followUp.costLines
  );
  const kitchenStockOpts = {
    kitchenOnly: true as const,
    shopId,
    recipeOnly: true,
    settleFallbackNoRecipe: true,
    allowNegative: followUp.allowNegativeStock,
  };

  await ensureRestaurantWarehouses(supabase, shopId);
  await validateKitchenStockForInvoiceLines(supabase, shopId, costLines, {
    allowNegative: followUp.allowNegativeStock,
    recipeOnly: true,
    settleFallbackNoRecipe: true,
  });

  if (followUp.linesToRestore.length) {
    const restoreLines = await enrichInvoiceCostLinesWithSizeNames(
      supabase,
      followUp.linesToRestore
    );
    await restoreStockForInvoiceLines(supabase, restoreLines, kitchenStockOpts);
  }
  await deductStockForInvoiceLines(supabase, costLines, kitchenStockOpts);

  try {
    await updateInvoiceResilient(supabase, invoiceId, { stock_deducted: true });
  } catch {
    /* legacy schema without stock_deducted */
  }
}

export type SettleRestaurantOrderInput = {
  shopId: string;
  invoiceId: string;
  items: {
    product_id: string;
    quantity: number;
    unit_price: number;
    menu_size_id?: string | null;
    menu_size_name?: string | null;
    packing_name?: string | null;
  }[];
  netTotal: number;
  taxAmount: number;
  taxRate: number;
  discount: number;
  paymentMode: "cash" | "bank" | "online" | "card" | "credit";
  receivedAmount: number;
  partyId: string | null;
  accountId: string | null;
  registerSessionId: string | null;
  waiterId?: string | null;
  riderId?: string | null;
  tableId?: string | null;
};

export type SettleRestaurantOrderOptions = {
  /** Payment closes first; kitchen stock runs in a POS background task. */
  deferKitchenStock?: boolean;
};

/** Finalize payment - like src FastFoodOrderHistory.mark_order_paid */
export async function settleRestaurantOrder(
  supabase: SupabaseClient,
  input: SettleRestaurantOrderInput,
  options?: SettleRestaurantOrderOptions
): Promise<SettleRestaurantOrderResult> {
  // Phase 3 policy (RST-05): restaurant settle is online-only (no silent offline queue)
  if (typeof navigator !== "undefined" && !navigator.onLine && !usesLocalDatabase()) {
    throw new Error(
      "Restaurant settlement requires an internet connection. Offline KOT/settle is blocked to protect kitchen and stock accuracy."
    );
  }

  const {
    shopId,
    invoiceId,
    items,
    netTotal,
    taxAmount,
    taxRate,
    discount,
    paymentMode,
    receivedAmount,
    partyId,
    accountId,
    registerSessionId,
    waiterId,
    riderId,
    tableId,
  } = input;

  let { data: invoiceRow, error: invLoadErr } = await supabase
    .from("invoices")
    .select("restaurant_order_status, status, stock_deducted")
    .eq("id", invoiceId)
    .maybeSingle();
  if (invLoadErr && isSupabaseMissingColumnError(invLoadErr.message, "stock_deducted")) {
    const fb = await supabase
      .from("invoices")
      .select("restaurant_order_status, status")
      .eq("id", invoiceId)
      .maybeSingle();
    invoiceRow = fb.data ? { ...fb.data, stock_deducted: false } : null;
  }

  if (!invoiceRow) {
    throw new Error("Order not found.");
  }
  if (invoiceRow.status !== "draft") {
    throw new Error("This order is already paid or closed.");
  }
  const orderStatus = normalizeOrderStatus(invoiceRow.restaurant_order_status);
  if (!canSettleOrder(orderStatus)) {
    throw new Error("This order cannot be settled.");
  }

  const paidAmt = paymentMode === "credit" ? receivedAmount : netTotal;
  const remainingDue = Math.max(0, netTotal - paidAmt);

  let costLines: InvoiceLineForCost[] = items.map((item) => ({
    product_id: item.product_id,
    quantity: item.quantity,
    menu_size_id: item.menu_size_id,
    menu_size_name: item.menu_size_name,
    packing_name: item.packing_name,
  }));
  costLines = await enrichInvoiceCostLinesWithSizeNames(supabase, costLines);

  const { data: shopRow } = await supabase
    .from("shops")
    .select("allow_negative_stock")
    .eq("id", shopId)
    .maybeSingle();
  const allowNegativeStock =
    !!shopRow?.allow_negative_stock || isFlame9Brand();
  const kitchenStockOpts = {
    kitchenOnly: true as const,
    shopId,
    recipeOnly: true,
    settleFallbackNoRecipe: true,
    allowNegative: allowNegativeStock,
  };

  /** Kitchen deduct/restore only here (settle). Edits and Send KOT never touch stock. */
  let linesToRestore: InvoiceLineForCost[] = [];
  if (invoiceRow.stock_deducted) {
    const { data: prevItems } = await supabase
      .from("invoice_items")
      .select("product_id, quantity, packing_name, menu_size_id")
      .eq("invoice_id", invoiceId);
    linesToRestore = await enrichInvoiceCostLinesWithSizeNames(
      supabase,
      invoiceLinesForCost(
        (prevItems || []).map((it: any) => ({
          product_id: it.product_id,
          quantity: Number(it.quantity),
          packing_name: it.packing_name,
          menu_size_id: it.menu_size_id,
        }))
      )
    );
  }

  /** Sync checkout lines to DB before KOT + costing (billing desk may not have saved edits). */
  await replaceInvoiceItemsForSettlement(supabase, invoiceId, items);

  await ensureKitchenTicketForSettlement(supabase, {
    shopId,
    invoiceId,
    tableId: tableId ?? null,
    waiterId: waiterId ?? null,
    items: items.map((item) => ({
      product_id: item.product_id,
      quantity: item.quantity,
    })),
  });

  if (!options?.deferKitchenStock) {
    await ensureRestaurantWarehouses(supabase, shopId);
    await validateKitchenStockForInvoiceLines(supabase, shopId, costLines, {
      allowNegative: allowNegativeStock,
      recipeOnly: true,
      settleFallbackNoRecipe: true,
    });
  }

  const ingredientCost = await computeInvoiceIngredientCost(supabase, costLines);
  const profitAmount = roundMoney(Math.max(0, netTotal - ingredientCost));
  const lineCogsMap = await computeLineUnitCogsMap(supabase, costLines);

  await replaceInvoiceItemsForSettlement(
    supabase,
    invoiceId,
    items,
    lineCogsMap
  );

  await updateInvoiceResilient(supabase, invoiceId, {
    party_id: partyId,
    total_amount: netTotal,
    discount,
    tax_rate: taxRate,
    tax_amount: taxAmount,
    cost_amount: ingredientCost,
    profit_amount: profitAmount,
    status: paymentMode === "credit" ? (receivedAmount > 0 ? "partial" : "unpaid") : "paid",
    paid_amount: paidAmt,
    payment_mode: paymentMode,
    register_session_id: registerSessionId,
    account_id: paymentMode !== "credit" ? accountId : null,
    waiter_id: waiterId || null,
    rider_id: riderId || null,
    restaurant_order_status: "settled",
    stock_deducted: false,
  });

  if (!options?.deferKitchenStock) {
    if (linesToRestore.length) {
      await restoreStockForInvoiceLines(supabase, linesToRestore, kitchenStockOpts);
    }
    try {
      await deductStockForInvoiceLines(supabase, costLines, kitchenStockOpts);
      try {
        await updateInvoiceResilient(supabase, invoiceId, { stock_deducted: true });
      } catch {
        /* legacy schema */
      }
    } catch (stockErr) {
      const msg =
        stockErr instanceof Error
          ? stockErr.message
          : "Kitchen stock update failed after payment.";
      throw new Error(
        `Payment saved but kitchen stock failed: ${msg} Open Warehouse or retry from support.`
      );
    }
  }

  try {
    await syncKitchenOrdersForRestaurantStatus(supabase, invoiceId, "settled");
  } catch (syncErr) {
    console.warn(
      "[settle] kitchen status sync:",
      syncErr instanceof Error ? syncErr.message : syncErr
    );
  }

  if ((paymentMode !== "credit" || paidAmt > 0) && accountId) {
    const { data: acc } = await supabase
      .from("cash_accounts")
      .select("current_balance")
      .eq("id", accountId)
      .maybeSingle();

    if (acc) {
      await supabase
        .from("cash_accounts")
        .update({ current_balance: Number(acc.current_balance || 0) + paidAmt })
        .eq("id", accountId);
    }

    const { error: acctTxErr } = await supabase.from("account_transactions").insert({
      shop_id: shopId,
      account_id: accountId,
      type: "deposit",
      amount: paidAmt,
      ref_type: "invoice",
      ref_id: invoiceId,
      remarks: `Restaurant Order Settlement #${invoiceId.slice(0, 8).toUpperCase()}`,
    });
    if (acctTxErr && !acctTxErr.message?.toLowerCase().includes("does not exist")) {
      console.warn("[settle] account_transactions:", acctTxErr.message);
    }
  }

  if (paymentMode === "credit" && remainingDue > 0 && partyId) {
    const { error: balErr } = await supabase.rpc("increment_party_balance", {
      p_id: partyId,
      amount: remainingDue,
    });
    if (balErr) throw balErr;

    const { error: crErr } = await supabase.from("credit_transactions").insert({
      shop_id: shopId,
      customer_id: partyId,
      amount: remainingDue,
      transaction_type: "charge",
      remarks: `Credit sale - Restaurant Order #${invoiceId.slice(0, 8).toUpperCase()}`,
    });
    if (crErr && !crErr.message?.toLowerCase().includes("does not exist")) {
      console.warn("[settle] credit_transactions:", crErr.message);
    }
  }

  if (tableId) {
    await supabase
      .from("restaurant_tables")
      .update({ active_invoice_id: null, status: "cleaning" })
      .eq("id", tableId);
  }

  if (options?.deferKitchenStock) {
    return {
      stockFollowUp: {
        costLines,
        linesToRestore,
        allowNegativeStock,
      },
    };
  }
  return {};
}

export async function cancelRestaurantOrder(
  supabase: SupabaseClient,
  invoiceId: string,
  tableId?: string | null
): Promise<void> {
  const { data: inv } = await supabase
    .from("invoices")
    .select(
      "status, restaurant_order_status, stock_deducted, cost_amount, table_id, total_amount, shop_id"
    )
    .eq("id", invoiceId)
    .maybeSingle();

  if (!inv) throw new Error("Order not found.");

  const gate = canCancelRestaurantOrder({
    orderStatus: normalizeOrderStatus(inv.restaurant_order_status),
    invoiceStatus: inv.status,
  });
  if (!gate.allowed) {
    throw new Error(gate.reason || "This order cannot be cancelled.");
  }

  const { data: itemRows } = await supabase
    .from("invoice_items")
    .select("product_id, quantity, packing_name, menu_size_id")
    .eq("invoice_id", invoiceId);

  const lines: InvoiceLineForCost[] = (itemRows || []).map((i: any) => ({
    product_id: i.product_id,
    quantity: Number(i.quantity),
    packing_name: i.packing_name,
    menu_size_id: i.menu_size_id,
  }));

  if (gate.phase === "before_prep") {
    if (inv.stock_deducted) {
      const sid = String(inv.shop_id ?? "").trim();
      await restoreStockForInvoiceLines(supabase, lines, {
        kitchenOnly: Boolean(sid),
        shopId: sid || undefined,
      });
    }
  }

  const keepCost = gate.phase === "after_ready" ? Number(inv.cost_amount || 0) : 0;
  const cancelPatch: Record<string, unknown> = {
    restaurant_order_status: "cancelled",
    status: "cancelled",
    paid_amount: 0,
    total_amount: 0,
    discount: 0,
    tax_amount: 0,
    delivery_fee: 0,
    additional_charges: 0,
    cost_amount: keepCost,
    profit_amount: 0 - keepCost,
    stock_deducted: false,
  };

  const { error: cancelErr } = await supabase.from("invoices").update(cancelPatch).eq("id", invoiceId);
  if (cancelErr) {
    const { status: _s, stock_deducted: _d, ...withoutExtras } = cancelPatch as any;
    await supabase
      .from("invoices")
      .update({
        ...withoutExtras,
        status: "draft",
      })
      .eq("id", invoiceId);
  }

  await supabase.from("kitchen_orders").update({ status: "voided" }).eq("invoice_id", invoiceId);

  const freeTableId = tableId || inv.table_id;
  if (freeTableId) {
    await supabase
      .from("restaurant_tables")
      .update({ active_invoice_id: null, status: "available" })
      .eq("id", freeTableId);
  }
}
