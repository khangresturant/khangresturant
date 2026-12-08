import type { SupabaseClient } from "@supabase/supabase-js";
import { isLocalSqliteEnabled } from "@/lib/config";
import { isFlame9Brand } from "@/lib/deployment/flame9-brand";
import { staffPhone } from "@/lib/restaurant-riders";
import {
  decodeKitchenLineRemarksFromStorage,
  encodeKitchenLineRemarksForStorage,
  fetchInvoiceKitchenKotLines,
} from "@/lib/restaurant-kot-line-build";
import type { RestaurantKOTLine } from "@/lib/restaurant-receipt-print";
import type { RestaurantBillChangeLine } from "@/lib/restaurant-bill-edit";
import { formatKitchenAmendmentNote } from "@/lib/restaurant-bill-edit";

export type KitchenTicketLine = {
  product_id: string;
  quantity: number;
  remarks?: string | null;
};

/** Local/mock Supabase has no realtime - poll KDS/KOT screens. */
export function shouldPollKitchenLive(): boolean {
  const onDesktop =
    typeof window !== "undefined" && window.electronAPI?.isDesktop === true;
  return (
    isFlame9Brand() ||
    isLocalSqliteEnabled() ||
    process.env.NEXT_PUBLIC_USE_MOCK === "true" ||
    onDesktop
  );
}

export const KITCHEN_POLL_INTERVAL_MS = 4000;

export async function countKitchenTicketsForInvoice(
  supabase: SupabaseClient,
  invoiceId: string
): Promise<number> {
  const { data } = await supabase
    .from("kitchen_orders")
    .select("id")
    .eq("invoice_id", invoiceId)
    .not("status", "eq", "voided");
  return data?.length ?? 0;
}

/** Low-level insert — prefer {@link dispatchFullBillKitchenTicket} for invoice orders (full bill only). */
export async function dispatchKitchenTicket(
  supabase: SupabaseClient,
  params: {
    shopId: string;
    invoiceId: string;
    tableId: string | null;
    waiterId: string | null;
    lines: KitchenTicketLine[];
    stationId?: string | null;
    kitchenHub?: string | null;
  }
): Promise<{ kotId: string }> {
  if (!params.lines.length) {
    throw new Error("No items to send to kitchen.");
  }

  const kotBase = {
    shop_id: params.shopId,
    table_id: params.tableId,
    invoice_id: params.invoiceId,
    status: "cooking" as const,
    waiter_id: params.waiterId,
  };

  let newKot: { id: string } | null = null;
  let kotErr: { message?: string } | null = null;

  ({ data: newKot, error: kotErr } = await supabase
    .from("kitchen_orders")
    .insert({
      ...kotBase,
      ...(params.stationId ? { station_id: params.stationId } : {}),
      ...(params.kitchenHub ? { kitchen_hub: params.kitchenHub } : {}),
    })
    .select("id")
    .single());

  if (
    kotErr &&
    (kotErr.message?.includes("station_id") ||
      kotErr.message?.includes("kitchen_hub") ||
      kotErr.message?.includes("schema cache"))
  ) {
    ({ data: newKot, error: kotErr } = await supabase
      .from("kitchen_orders")
      .insert(kotBase)
      .select("id")
      .single());
  }

  if (kotErr || !newKot?.id) {
    throw new Error(kotErr?.message || "Failed to create kitchen ticket.");
  }

  const { error: itemsErr } = await supabase.from("kitchen_order_items").insert(
    params.lines.map((line) => ({
      kitchen_order_id: newKot!.id,
      product_id: line.product_id,
      quantity: line.quantity,
      remarks: line.remarks || null,
    }))
  );

  if (itemsErr) throw itemsErr;

  // POSRESTURANT: ticket sits in kitchen queue as pending until cook starts.
  await supabase
    .from("invoices")
    .update({ restaurant_order_status: "pending" })
    .eq("id", params.invoiceId);

  return { kotId: newKot.id };
}

export type KitchenTicketDisplayItem = {
  id: string;
  product_name: string;
  quantity: number;
  remarks?: string | null;
};

/** Invoice-backed ticket lines for KDS / KOT queue (sizes, deals, notes). */
export function kitchenKotLinesToDisplayItems(
  kotLines: Awaited<ReturnType<typeof fetchInvoiceKitchenKotLines>>
): KitchenTicketDisplayItem[] {
  return kotLines.map((l, index) => ({
    id: `inv-line-${index}`,
    product_name: l.name,
    quantity: Number(l.quantity) || 0,
    remarks: l.remarks ?? null,
  }));
}

export async function loadInvoiceKitchenDisplayItems(
  supabase: SupabaseClient,
  invoiceId: string
): Promise<KitchenTicketDisplayItem[]> {
  const lines = await fetchInvoiceKitchenKotLines(supabase, invoiceId);
  return kitchenKotLinesToDisplayItems(lines);
}

/** Batch-load display lines per invoice (KDS / KOT lists). */
export async function loadKitchenDisplayItemsByInvoice(
  supabase: SupabaseClient,
  invoiceIds: string[]
): Promise<Map<string, KitchenTicketDisplayItem[]>> {
  const unique = [...new Set(invoiceIds.filter(Boolean))];
  const map = new Map<string, KitchenTicketDisplayItem[]>();
  await Promise.all(
    unique.map(async (invoiceId) => {
      map.set(invoiceId, await loadInvoiceKitchenDisplayItems(supabase, invoiceId));
    })
  );
  return map;
}

/** Standard invoice KOT: entire current bill + optional edit / update note on first line. */
export async function dispatchFullBillKitchenTicket(
  supabase: SupabaseClient,
  params: {
    shopId: string;
    invoiceId: string;
    tableId: string | null;
    waiterId: string | null;
    stationId?: string | null;
    kitchenHub?: string | null;
    amendmentChanges?: RestaurantBillChangeLine[];
    revisionNumber?: number;
    editedBy?: string | null;
    /** POS cart KOT lines if invoice_items load fails (e.g. deal meta / schema). */
    fallbackKotLines?: (RestaurantKOTLine & {
      product_id: string;
      category_id?: string | null;
    })[];
    /** Legacy minimal fallback when only product/qty known. */
    fallbackLines?: KitchenTicketLine[];
  }
): Promise<{ kotId: string }> {
  let kotLines = await fetchInvoiceKitchenKotLines(supabase, params.invoiceId);
  if (!kotLines.length && params.fallbackKotLines?.length) {
    kotLines = params.fallbackKotLines;
  } else if (!kotLines.length && params.fallbackLines?.length) {
    kotLines = params.fallbackLines.map((line) => ({
      product_id: line.product_id,
      name: line.remarks?.split(" — ")[0] || "Item",
      quantity: line.quantity,
      remarks: line.remarks ?? null,
      sizeLabel: null,
      category_id: null,
    }));
  }
  if (!kotLines.length) {
    throw new Error("No items on bill to send to kitchen.");
  }
  const amendmentNote = params.amendmentChanges?.length
    ? formatKitchenAmendmentNote(params.amendmentChanges, {
        revisionNumber: params.revisionNumber,
        editedBy: params.editedBy,
      })
    : "";

  const lines: KitchenTicketLine[] = kotLines.map((l, index) => {
    const baseRemark = encodeKitchenLineRemarksForStorage(l);
    const remark =
      index === 0 && amendmentNote
        ? baseRemark
          ? `${amendmentNote}\n${baseRemark}`
          : amendmentNote
        : baseRemark;
    return {
      product_id: l.product_id,
      quantity: l.quantity,
      remarks: remark,
    };
  });

  return dispatchKitchenTicket(supabase, {
    shopId: params.shopId,
    invoiceId: params.invoiceId,
    tableId: params.tableId,
    waiterId: params.waiterId,
    stationId: params.stationId,
    kitchenHub: params.kitchenHub,
    lines,
  });
}

/** Start cooking on a ticket with no linked invoice (manual KOT queue). */
export async function startKitchenTicketCooking(
  supabase: SupabaseClient,
  kitchenOrderId: string
): Promise<void> {
  const { error } = await supabase
    .from("kitchen_orders")
    .update({ status: "cooking" })
    .eq("id", kitchenOrderId);
  if (error) throw error;
}

/** Load a kitchen ticket for thermal reprint (KDS / order history). */
export async function loadKitchenTicketForPrint(
  supabase: SupabaseClient,
  kitchenOrderId: string
): Promise<{
  kotId: string;
  orderNumber: string | null;
  tableName: string;
  serviceType: string;
  customerName: string | null;
  customerPhone: string | null;
  customerAddress: string | null;
  specialInstructions: string | null;
  waiterName: string | null;
  riderName: string | null;
  riderPhone: string | null;
  items: {
    name: string;
    quantity: number;
    remarks?: string | null;
    sizeLabel?: string | null;
    product_id?: string;
    category_id?: string | null;
  }[];
} | null> {
  const { data: ko, error } = await supabase
    .from("kitchen_orders")
    .select(`
      id,
      invoice_id,
      waiter_id,
      restaurant_tables ( name ),
      kitchen_order_items (
        quantity,
        remarks,
        products ( name )
      )
    `)
    .eq("id", kitchenOrderId)
    .maybeSingle();

  if (error || !ko) return null;

  let invoice: {
    order_number?: string | null;
    service_type?: string | null;
    customer_name?: string | null;
    customer_phone?: string | null;
    customer_address?: string | null;
    special_instructions?: string | null;
    waiter_id?: string | null;
    rider_id?: string | null;
  } | null = null;
  if (ko.invoice_id) {
    const { data: inv } = await supabase
      .from("invoices")
      .select(
        "order_number, service_type, customer_name, customer_phone, customer_address, special_instructions, waiter_id, rider_id"
      )
      .eq("id", ko.invoice_id)
      .maybeSingle();
    invoice = inv;
  }

  const waiterId = ko.waiter_id || invoice?.waiter_id;
  let waiterName: string | null = null;
  if (waiterId) {
    const { data: w } = await supabase
      .from("user_profiles")
      .select("name")
      .eq("id", waiterId)
      .maybeSingle();
    waiterName = w?.name || null;
  }

  let riderName: string | null = null;
  let riderPhone: string | null = null;
  if (invoice?.rider_id) {
    const { data: r } = await supabase
      .from("user_profiles")
      .select("name, phone, permissions")
      .eq("id", invoice.rider_id)
      .maybeSingle();
    riderName = r?.name || null;
    riderPhone = staffPhone(r);
  }

  const tableName =
    (ko as { restaurant_tables?: { name?: string } | null }).restaurant_tables?.name ||
    (invoice?.service_type === "delivery"
      ? "Delivery"
      : invoice?.service_type === "takeaway"
        ? "Takeaway"
        : "Counter");

  const payload = {
    kotId: ko.id,
    orderNumber: invoice?.order_number || null,
    tableName,
    serviceType: invoice?.service_type || "takeaway",
    customerName: invoice?.customer_name || null,
    customerPhone: invoice?.customer_phone || null,
    customerAddress: invoice?.customer_address || null,
    specialInstructions: invoice?.special_instructions || null,
    waiterName,
    riderName,
    riderPhone,
    items: [] as {
      name: string;
      quantity: number;
      remarks?: string | null;
      description?: string | null;
      sizeLabel?: string | null;
      product_id?: string;
      category_id?: string | null;
    }[],
  };

  if (ko.invoice_id) {
    const fromBill = await fetchInvoiceKitchenKotLines(supabase, ko.invoice_id);
    if (fromBill.length > 0) {
      payload.items = fromBill.map(
        ({
          name,
          quantity,
          sizeLabel,
          remarks,
          description,
          product_id,
          category_id,
        }) => ({
          name,
          quantity,
          sizeLabel,
          remarks,
          description,
          product_id,
          category_id,
        })
      );
      return payload;
    }
  }

  payload.items = (
    (ko as {
      kitchen_order_items?: {
        quantity: number;
        remarks?: string | null;
        products?: { name?: string } | null;
      }[];
    }).kitchen_order_items || []
  ).map((item) => ({
    name: item.products?.name || "Item",
    quantity: Number(item.quantity) || 0,
    remarks: item.remarks || null,
  }));
  return payload;
}

export async function loadLatestKOTForInvoice(
  supabase: SupabaseClient,
  invoiceId: string
): Promise<string | null> {
  const { data } = await supabase
    .from("kitchen_orders")
    .select("id")
    .eq("invoice_id", invoiceId)
    .not("status", "eq", "voided")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.id || null;
}
