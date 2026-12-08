"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import {
  ClipboardList, Search, Loader2, RefreshCw, ChefHat, CreditCard,
  Printer, Ban, ExternalLink, ChevronLeft, ChevronRight, AlertTriangle,
} from "lucide-react";
import { useShop } from "@/context/ShopContext";
import { useLanguage } from "@/context/LanguageContext";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  type RestaurantOrderStatus,
  RESTAURANT_ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  ACTIVE_ORDER_STATUSES,
  getPaymentStatus,
  updateOrderStatus,
  cancelRestaurantOrder,
  markBillPrinted,
  canMarkPaidInHistory,
  canPrintGuestBill,
  normalizeOrderStatus,
  canCancelRestaurantOrder,
} from "@/lib/restaurant-orders";
import { SettleOrderDialog, type SettleOrderData } from "@/components/restaurant/SettleOrderDialog";
import { DEFAULT_RECEIPT_SETTINGS } from "@/components/ReceiptTemplate";
import { KITCHEN_POLL_INTERVAL_MS, shouldPollKitchenLive } from "@/lib/restaurant-kitchen";
import {
  companyRowToShopDetails,
  mergeRestaurantPrintProfile,
} from "@/lib/restaurant-print-profile";
import {
  mapDbInvoiceItemsToReceiptLines,
  printRestaurantGuestBill,
  printRestaurantKOTDispatch,
  printRestaurantRevisedGuestBill,
} from "@/lib/restaurant-receipt-print";
import { loadLatestKOTForInvoice } from "@/lib/restaurant-kitchen";
import { invoiceItemsToKitchenKotLines } from "@/lib/restaurant-kot-line-build";
import { staffPhone } from "@/lib/restaurant-riders";
import { RestaurantBillEditHistoryModal } from "@/components/restaurant/RestaurantBillEditHistoryModal";
import {
  loadRestaurantBillEditPrefs,
  parseRestaurantEditHistory,
  resolveRestaurantRevisedBillReprint,
  type RestaurantBillEditHistoryEntry,
} from "@/lib/restaurant-bill-edit";
import { invoiceItemDisplayName } from "@/lib/restaurant-deal-slots";
import {
  computeInvoiceIngredientCost,
  roundMoney,
} from "@/lib/restaurant-recipe-cost";
import { invoiceLinesForCost } from "@/lib/restaurant-orders";

type OrderRow = {
  id: string;
  order_number: string | null;
  created_at: string;
  total_amount: number;
  cost_amount?: number | null;
  profit_amount?: number | null;
  discount: number;
  tax_rate: number;
  tax_amount: number;
  status: string;
  payment_mode?: string | null;
  paid_amount?: number | null;
  is_edited?: boolean;
  edit_history?: RestaurantBillEditHistoryEntry[] | null;
  restaurant_order_status: RestaurantOrderStatus | null;
  service_type: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  customer_address?: string | null;
  special_instructions?: string | null;
  delivery_fee?: number | null;
  additional_charges?: number | null;
  party_id: string | null;
  table_id: string | null;
  waiter_id?: string | null;
  rider_id?: string | null;
  parties: { name: string } | null;
  invoice_items: {
    product_id: string;
    quantity: number;
    unit_price: number;
    packing_name?: string | null;
    menu_size_id?: string | null;
    products: { name: string } | null;
  }[];
  tableName?: string;
};

const STATUS_OPTIONS = ["all", "pending", "preparing", "ready", "delivered", "bill_printed", "settled", "cancelled"];
const PAYMENT_OPTIONS = ["all", "pending", "paid", "partial", "unpaid", "cancelled"];
const DATE_OPTIONS = ["today", "yesterday", "week", "month", "all"];
const SERVICE_OPTIONS = ["all", "dining", "takeaway", "delivery"];

function computeDateRange(dateFilter: string) {
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (dateFilter === "today") return { start: start.toISOString(), end: null as string | null };
  if (dateFilter === "yesterday") {
    start.setDate(start.getDate() - 1);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { start: start.toISOString(), end: end.toISOString() };
  }
  if (dateFilter === "week") {
    start.setDate(start.getDate() - 7);
    return { start: start.toISOString(), end: null };
  }
  if (dateFilter === "month") {
    start.setMonth(start.getMonth() - 1);
    return { start: start.toISOString(), end: null };
  }
  return { start: null, end: null };
}

/** Skip re-render if visible order data unchanged */
function ordersSnapshotKey(rows: OrderRow[]): string {
  return rows
    .map((o) => {
      const histLen = o.edit_history?.length ?? 0;
      const histTail = o.edit_history?.[histLen - 1]?.edited_at ?? "";
      return [
        o.id,
        o.restaurant_order_status,
        o.status,
        o.total_amount,
        o.cost_amount ?? "",
        o.profit_amount ?? "",
        o.is_edited ? 1 : 0,
        histLen,
        histTail,
        o.order_number,
        o.customer_name,
      ].join(":");
    })
    .join("|");
}

export default function RestaurantOrdersPage() {
  const { shopId, shopName, shopPhone, shopAddress, shopEmail } = useShop();
  const { language } = useLanguage();
  const supabase = useMemo(() => createClient(), []);
  const isEn = language === "en";
  const refreshDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSilentRefreshRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);
  const loadOrdersRef = useRef<(opts?: { silent?: boolean }) => Promise<void>>(async () => {});

  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [migrationNeeded, setMigrationNeeded] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [serviceFilter, setServiceFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("week");
  const [page, setPage] = useState(1);
  const [settleOrder, setSettleOrder] = useState<SettleOrderData | null>(null);
  const [receiptSettings, setReceiptSettings] = useState<any>(DEFAULT_RECEIPT_SETTINGS);
  const [companyDetails, setCompanyDetails] = useState<Record<string, unknown> | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyOrder, setHistoryOrder] = useState<OrderRow | null>(null);
  const [staff, setStaff] = useState<{ id: string; name: string; phone?: string | null }[]>([]);
  const pageSize = 50;

  useEffect(() => {
    if (!shopId) return;
    (async () => {
      const [{ data: printData }, { data: companyData }, { data: staffData }] = await Promise.all([
        supabase
          .from("print_settings")
          .select("receipt_page_size, receipt_font, receipt_font_size, receipt_design_settings")
          .eq("shop_id", shopId)
          .maybeSingle(),
        supabase.from("company_details").select("*").eq("shop_id", shopId).maybeSingle(),
        supabase.from("user_profiles").select("id, name, phone, permissions").eq("shop_id", shopId),
      ]);
      if (companyData) setCompanyDetails(companyData as Record<string, unknown>);
      setStaff((staffData || []) as { id: string; name: string; phone?: string | null }[]);
      setReceiptSettings(
        mergeRestaurantPrintProfile(
          companyData as Record<string, unknown> | null,
          printData as Record<string, unknown> | null
        )
      );
    })();
  }, [shopId, supabase]);

  const loadOrders = useCallback(async (opts?: { silent?: boolean }) => {
    if (!shopId) return;
    const silent = opts?.silent === true || hasLoadedOnceRef.current;
    if (!silent) setInitialLoading(true);
    try {
      const { data: tables } = await supabase.from("restaurant_tables").select("id, name, active_invoice_id").eq("shop_id", shopId);

      const applyDateFilters = (q: ReturnType<typeof supabase.from>) => {
        const { start, end } = computeDateRange(dateFilter);
        let next = q;
        if (start) next = next.gte("created_at", start);
        if (end) next = next.lt("created_at", end);
        return next;
      };

      const fullSelect = `
          id, order_number, created_at, total_amount, cost_amount, profit_amount, discount, tax_rate, tax_amount, status,
          payment_mode, paid_amount,
          is_edited, edit_history,
          restaurant_order_status, service_type, customer_name, customer_phone, customer_address,
          special_instructions, delivery_fee, additional_charges, table_id, party_id,
          waiter_id, rider_id,
          parties ( name ),
          invoice_items ( product_id, quantity, unit_price, packing_name, menu_size_id, products ( name ) )
        `;
      const legacySelect = `
          id, order_number, created_at, total_amount, discount, tax_rate, tax_amount, status,
          payment_mode, paid_amount,
          restaurant_order_status, service_type, customer_name, customer_phone, customer_address,
          special_instructions, delivery_fee, additional_charges, table_id, party_id,
          waiter_id, rider_id,
          parties ( name ),
          invoice_items ( product_id, quantity, unit_price, products ( name ) )
        `;

      let q = applyDateFilters(
        supabase
          .from("invoices")
          .select(fullSelect)
          .eq("shop_id", shopId)
          .not("service_type", "is", null)
          .order("created_at", { ascending: false })
          .limit(500)
      );

      let { data, error } = await q;
      if (error) {
        if (error.message.includes("service_type") || error.message.includes("restaurant_order_status")) {
          setMigrationNeeded(true);
          setOrders([]);
          return;
        }
        const needsLegacy =
          error.message.includes("menu_size_id") ||
          error.message.includes("packing_name") ||
          error.message.includes("cost_amount") ||
          error.message.includes("profit_amount") ||
          error.message.includes("edit_history") ||
          error.message.includes("is_edited");
        if (needsLegacy) {
          const fb = await applyDateFilters(
            supabase
              .from("invoices")
              .select(legacySelect)
              .eq("shop_id", shopId)
              .not("service_type", "is", null)
              .order("created_at", { ascending: false })
              .limit(500)
          );
          if (fb.error) throw fb.error;
          data = (fb.data || []).map((inv: any) => ({
            ...inv,
            cost_amount: inv.cost_amount ?? null,
            profit_amount: inv.profit_amount ?? null,
            is_edited: inv.is_edited ?? false,
            edit_history: inv.edit_history ?? null,
            invoice_items: (inv.invoice_items || []).map((it: any) => ({
              ...it,
              packing_name: it.packing_name ?? null,
              menu_size_id: it.menu_size_id ?? null,
            })),
          }));
          error = null;
        } else {
          throw error;
        }
      }

      setMigrationNeeded(false);
      const tableList = tables || [];
      const mapped: OrderRow[] = await Promise.all(
        (data || []).map(async (inv: any) => {
          const t = tableList.find((x: any) => x.id === inv.table_id || x.active_invoice_id === inv.id);
          const row: OrderRow = {
            ...inv,
            edit_history: parseRestaurantEditHistory(inv.edit_history),
            restaurant_order_status: normalizeOrderStatus(inv.restaurant_order_status),
            tableName:
              t?.name ||
              (inv.service_type === "takeaway"
                ? "Takeaway"
                : inv.service_type === "delivery"
                  ? "Delivery"
                  : "Dine-In"),
          };
          const items = row.invoice_items || [];
          const isOpenBill =
            row.status === "draft" &&
            row.restaurant_order_status !== "settled" &&
            row.restaurant_order_status !== "cancelled";
          if (isOpenBill && items.length > 0) {
            const lines = invoiceLinesForCost(
              items.map((it) => ({
                product_id: it.product_id,
                quantity: Number(it.quantity),
                packing_name: it.packing_name,
                menu_size_id: it.menu_size_id,
              }))
            );
            const cost = roundMoney(await computeInvoiceIngredientCost(supabase, lines));
            row.cost_amount = cost;
            row.profit_amount = roundMoney(
              Math.max(0, Number(row.total_amount || 0) - cost)
            );
          }
          return row;
        })
      );

      const nextKey = ordersSnapshotKey(mapped);
      setOrders((prev) => (ordersSnapshotKey(prev) === nextKey ? prev : mapped));
      hasLoadedOnceRef.current = true;
    } catch (err: any) {
      if (!silent) toast.error(err.message);
    } finally {
      setInitialLoading(false);
    }
  }, [shopId, supabase, dateFilter]);

  loadOrdersRef.current = loadOrders;

  const scheduleSilentRefresh = useCallback(() => {
    const now = Date.now();
    if (now - lastSilentRefreshRef.current < 2500) return;

    if (refreshDebounceRef.current) clearTimeout(refreshDebounceRef.current);
    refreshDebounceRef.current = setTimeout(() => {
      lastSilentRefreshRef.current = Date.now();
      void loadOrdersRef.current({ silent: true });
    }, 800);
  }, []);

  const onInvoiceUpdate = useCallback(
    (payload: { new: Record<string, unknown>; old: Record<string, unknown> }) => {
      if (!payload.new?.service_type) return;
      const watch = [
        "restaurant_order_status",
        "status",
        "total_amount",
        "cost_amount",
        "profit_amount",
        "is_edited",
        "edit_history",
        "order_number",
        "customer_name",
        "customer_phone",
        "table_id",
      ];
      if (watch.some((k) => payload.new[k] !== payload.old[k])) {
        scheduleSilentRefresh();
      }
    },
    [scheduleSilentRefresh]
  );

  useEffect(() => {
    hasLoadedOnceRef.current = false;
    setInitialLoading(true);
  }, [shopId]);

  useEffect(() => {
    if (!shopId) return;
    void loadOrdersRef.current({ silent: hasLoadedOnceRef.current });
  }, [shopId, dateFilter]);

  useEffect(() => {
    if (!shopId) return;

    const channel = supabase
      .channel(`restaurant_order_history_${shopId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "invoices", filter: `shop_id=eq.${shopId}` },
        (payload: { new: Record<string, unknown> | null }) => {
          if (payload.new && (payload.new as { service_type?: string }).service_type) {
            scheduleSilentRefresh();
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "invoices", filter: `shop_id=eq.${shopId}` },
        (payload: any) => onInvoiceUpdate(payload as { new: Record<string, unknown>; old: Record<string, unknown> })
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "invoices", filter: `shop_id=eq.${shopId}` },
        () => scheduleSilentRefresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "kitchen_orders", filter: `shop_id=eq.${shopId}` },
        () => scheduleSilentRefresh()
      )
      .subscribe();

    return () => {
      if (refreshDebounceRef.current) clearTimeout(refreshDebounceRef.current);
      supabase.removeChannel(channel);
    };
  }, [shopId, supabase, scheduleSilentRefresh, onInvoiceUpdate]);

  useEffect(() => {
    if (!shopId) return;
    let pollId: ReturnType<typeof setInterval> | undefined;
    if (shouldPollKitchenLive()) {
      pollId = setInterval(() => {
        void loadOrdersRef.current({ silent: true });
      }, KITCHEN_POLL_INTERVAL_MS);
    }
    const refreshOnFocus = () => void loadOrdersRef.current({ silent: true });
    const onVisibility = () => {
      if (document.visibilityState === "visible") void loadOrdersRef.current({ silent: true });
    };
    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      if (pollId) clearInterval(pollId);
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [shopId]);

  useEffect(() => {
    if (!historyOpen || !historyOrder?.id) return;
    const fresh = orders.find((o) => o.id === historyOrder.id);
    if (fresh && ordersSnapshotKey([fresh]) !== ordersSnapshotKey([historyOrder])) {
      setHistoryOrder(fresh);
    }
  }, [orders, historyOpen, historyOrder]);

  const filtered = orders.filter((o) => {
    const q = searchQuery.toLowerCase();
    const cust = o.customer_name || o.parties?.name || "";
    const matchesSearch =
      !q ||
      (o.order_number || "").toLowerCase().includes(q) ||
      o.id.toLowerCase().includes(q) ||
      cust.toLowerCase().includes(q) ||
      (o.tableName || "").toLowerCase().includes(q);

    const st = o.restaurant_order_status || (o.status !== "draft" ? "settled" : "pending");
    const pay = getPaymentStatus(o);

    if (statusFilter !== "all" && st !== statusFilter) return false;
    if (paymentFilter !== "all" && pay !== paymentFilter) return false;
    if (serviceFilter !== "all" && (o.service_type || "dining") !== serviceFilter) return false;
    return matchesSearch;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleStatusChange = async (order: OrderRow, newStatus: RestaurantOrderStatus) => {
    try {
      await updateOrderStatus(supabase, order.id, newStatus);
      toast.success(`Order status → ${newStatus}`);
      scheduleSilentRefresh();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const handleCancel = async (order: OrderRow) => {
    const gate = canCancelRestaurantOrder({
      orderStatus: order.restaurant_order_status,
      invoiceStatus: order.status,
    });
    if (!gate.allowed) {
      toast.error(gate.reason || "Cannot cancel this order");
      return;
    }
    const msg =
      gate.phase === "before_prep"
        ? isEn
          ? `Cancel ${order.order_number || order.id.slice(0, 8)} before cooking?\nStock will be restored. Cost and payment = 0.`
          : "ککنگ سے پہلے منسوخ؟ اسٹاک واپس، لاگت/ادائیگی صفر۔"
        : isEn
          ? `Cancel ${order.order_number || order.id.slice(0, 8)} after kitchen ready?\nPayment = 0. Ingredient cost stays as loss.`
          : "تیار ہونے کے بعد منسوخ؟ ادائیگی صفر، لاگت نقصان رہے گی۔";
    if (!window.confirm(msg)) return;
    try {
      await cancelRestaurantOrder(supabase, order.id, order.table_id);
      toast.success(
        gate.phase === "before_prep"
          ? "Cancelled - stock restored, no cost."
          : "Cancelled - cost kept as kitchen loss."
      );
      scheduleSilentRefresh();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const shopDetailsForPrint = () =>
    companyRowToShopDetails(companyDetails, shopName);

  const orderGuestDetails = (order: OrderRow) => {
    const waiter = staff.find((s) => s.id === order.waiter_id);
    const rider = staff.find((s) => s.id === order.rider_id);
    return {
      customerName: order.customer_name || order.parties?.name || null,
      customerPhone: order.customer_phone || null,
      customerAddress: order.customer_address || null,
      waiterName: waiter?.name || null,
      riderName: rider?.name || null,
      riderPhone: staffPhone(rider),
      specialInstructions: order.special_instructions || null,
      deliveryFee: Number(order.delivery_fee || 0),
      additionalCharges: Number(order.additional_charges || 0),
    };
  };

  const handleReprintKOT = async (order: OrderRow) => {
    const kotId = await loadLatestKOTForInvoice(supabase, order.id);
    const productCategoryById = new Map<string, string>();
    for (const row of order.invoice_items || []) {
      const cid = (row.products as { category_id?: string } | null)?.category_id;
      if (row.product_id && cid) productCategoryById.set(row.product_id, cid);
    }
    const kotLines = invoiceItemsToKitchenKotLines(order.invoice_items || [], {
      productCategoryById,
    });
    if (!kotLines.length) {
      toast.error(isEn ? "No bill items to print on KOT." : "KOT کے لیے بل میں آئٹم نہیں۔");
      return;
    }
    const waiter = staff.find((s) => s.id === order.waiter_id);
    const rider = staff.find((s) => s.id === order.rider_id);
    await printRestaurantKOTDispatch(
      {
        orderNumber: order.order_number,
        tableName: order.tableName || null,
        serviceType: order.service_type,
        customerName: order.customer_name || order.parties?.name || null,
        customerPhone: order.customer_phone || null,
        customerAddress: order.customer_address || null,
        waiterName: waiter?.name || null,
        riderName: rider?.name || null,
        riderPhone: staffPhone(rider),
        specialInstructions: order.special_instructions || null,
        items: kotLines,
        settings: receiptSettings,
        shopDetails: shopDetailsForPrint(),
        companyRow: companyDetails,
        isReprint: true,
        kotTicketId: kotId,
      },
      { lineMeta: kotLines.map((it) => ({ ...it })), productIdToCategoryId: productCategoryById },
      { onError: (msg) => toast.error(msg) }
    );
  };

  const handleReprintPaidReceipt = async (order: OrderRow) => {
    const lines = mapDbInvoiceItemsToReceiptLines(order.invoice_items);
    const subtotal = lines.reduce((s, i) => s + i.unit_price * i.quantity, 0);
    const discount = Number(order.discount) || 0;
    const taxAmount = Number(order.tax_amount) || 0;
    const netTotal = Number(order.total_amount) || Math.max(0, subtotal + taxAmount - discount);
    await printRestaurantGuestBill(
      {
        invoiceId: order.id,
        orderNumber: order.order_number,
        tableName: order.tableName || null,
        serviceType: order.service_type,
        ...orderGuestDetails(order),
        items: lines,
        subtotal,
        discount,
        taxRate: Number(order.tax_rate) || 0,
        taxAmount,
        netTotal,
        settings: receiptSettings,
        shopDetails: shopDetailsForPrint(),
        companyRow: companyDetails,
        createdAt: order.created_at,
      },
      { onError: (msg) => toast.error(msg) }
    );
  };

  const handleReprintRevised = async (order: OrderRow) => {
    const lines = mapDbInvoiceItemsToReceiptLines(order.invoice_items);
    const subtotal = lines.reduce((s, i) => s + i.unit_price * i.quantity, 0);
    const netTotal =
      Number(order.total_amount) ||
      Math.max(0, subtotal + (Number(order.tax_amount) || 0) - (Number(order.discount) || 0));
    const baseInput = {
      invoiceId: order.id,
      orderNumber: order.order_number,
      tableName: order.tableName || null,
      serviceType: order.service_type,
      ...orderGuestDetails(order),
      items: lines,
      subtotal,
      discount: Number(order.discount) || 0,
      taxRate: Number(order.tax_rate) || 0,
      taxAmount: Number(order.tax_amount) || 0,
      netTotal,
      settings: receiptSettings,
      shopDetails: shopDetailsForPrint(),
      companyRow: companyDetails,
      createdAt: order.created_at,
    };
    const onError = (msg: string) =>
      toast.error(isEn ? msg : `${msg} - تھرمل پرنٹر ڈیفالٹ بنائیں`);
    const revised = resolveRestaurantRevisedBillReprint(order.edit_history, netTotal);
    const editPrefs = loadRestaurantBillEditPrefs(shopId);
    if (revised) {
      await printRestaurantRevisedGuestBill(
        {
          ...baseInput,
          ...revised,
          showChangeDetails: editPrefs.showChangeDetailsOnReceipt,
        },
        { onError }
      );
      return;
    }
    await printRestaurantGuestBill(baseInput, { onError });
  };

  const openOrderHistory = (order: OrderRow) => {
    setHistoryOrder(order);
    setHistoryOpen(true);
  };

  const handlePrintBill = async (order: OrderRow) => {
    if (order.status !== "draft") {
      window.open(`/public/receipt/${order.id}`, "_blank");
      return;
    }
    const st = order.restaurant_order_status || "pending";
    if (!canPrintGuestBill(st)) {
      toast.error(
        isEn
          ? "Guest bill already printed or order cannot be billed."
          : "بل پہلے پرنٹ ہو چکا یا آرڈر بل کے قابل نہیں۔"
      );
      return;
    }
    try {
      await markBillPrinted(supabase, order.id);
      const lines = mapDbInvoiceItemsToReceiptLines(order.invoice_items);
      const subtotal = lines.reduce((s, i) => s + i.unit_price * i.quantity, 0);
      const discount = Number(order.discount) || 0;
      const taxAmount = Number(order.tax_amount) || 0;
      const netTotal = Math.max(0, subtotal + taxAmount - discount);

      await printRestaurantGuestBill(
        {
          invoiceId: order.id,
          orderNumber: order.order_number,
          tableName: order.tableName || null,
          serviceType: order.service_type,
          ...orderGuestDetails(order),
          items: lines,
          subtotal,
          discount,
          taxRate: Number(order.tax_rate) || 0,
          taxAmount,
          netTotal,
          settings: receiptSettings,
          shopDetails: shopDetailsForPrint(),
          companyRow: companyDetails,
          createdAt: order.created_at,
        },
        {
          onError: (msg) =>
            toast.error(
              isEn
                ? `${msg} (Settings → Printers → default thermal printer)`
                : `${msg} - Windows میں تھرمل پرنٹر ڈیفالٹ بنائیں`
            ),
        }
      );

      toast.success(isEn ? "Guest bill printing - then tap Settle" : "بل پرنٹ - اب Settle کریں");
      scheduleSilentRefresh();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const openSettle = (order: OrderRow) => {
    const st = order.restaurant_order_status || "pending";
    if (!canMarkPaidInHistory(st, order.status)) {
      toast.error(
        isEn
          ? "Wait until kitchen marks ready (or print guest bill), then settle."
          : "پہلے بل پرنٹ کریں یا آرڈر تیار ہونے کا انتظار کریں۔"
      );
      return;
    }
    setSettleOrder({
      id: order.id,
      order_number: order.order_number,
      total_amount: order.total_amount,
      discount: order.discount,
      tax_rate: order.tax_rate,
      tax_amount: order.tax_amount,
      party_id: order.party_id,
      table_id: order.table_id,
      waiter_id: order.waiter_id,
      rider_id: order.rider_id,
      service_type: order.service_type,
      tableName: order.tableName,
      invoice_items: order.invoice_items.map((i) => ({
        product_id: i.product_id,
        quantity: Number(i.quantity),
        unit_price: Number(i.unit_price),
        packing_name: i.packing_name,
        menu_size_id: i.menu_size_id,
        menu_size_name:
          i.packing_name && !String(i.packing_name).startsWith("{")
            ? i.packing_name
            : null,
      })),
      line_items: order.invoice_items.map((i) => ({
        name: i.products?.name
          ? i.packing_name
            ? `${i.products.name} (${i.packing_name})`
            : i.products.name
          : "Item",
        quantity: Number(i.quantity),
        unit_price: Number(i.unit_price),
      })),
      customer_name: order.customer_name || order.parties?.name || null,
      customer_phone: order.customer_phone,
      customer_address: order.customer_address || null,
      waiterName: orderGuestDetails(order).waiterName,
      riderName: orderGuestDetails(order).riderName,
      riderPhone: orderGuestDetails(order).riderPhone,
      special_instructions: order.special_instructions || null,
      delivery_fee: order.delivery_fee || 0,
      additional_charges: order.additional_charges || 0,
    });
  };

  const fmtDate = (s: string) => new Date(s).toLocaleString();

  return (
    <div className="space-y-4 font-sans">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <div className="flex gap-2 items-center flex-wrap">
          <div className="text-[10px] text-emerald-600 font-semibold hidden sm:inline" title={isEn ? "Live updates - no page blink" : "لائیو اپڈیٹ"}>
            ● Live
          </div>
          <Button
            variant="outline"
            onClick={() => {
              void loadOrdersRef.current({ silent: true });
              toast.success(isEn ? "List updated" : "فہرست اپڈیٹ");
            }}
          >
            <RefreshCw size={14} className="mr-1" /> Refresh
          </Button>
          <Link href="/dashboard/restaurant/pos"><Button className="bg-blue-600 text-white"><ChefHat size={14} className="mr-1" /> New Order</Button></Link>
        </div>
      </div>

      {migrationNeeded && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-amber-900 text-sm"><AlertTriangle size={18} /> {isEn ? "Run DB migration first" : "پہلے DB migration چلائیں"}</div>
          <Link href="/dashboard/restaurant/setup-migration"><Button size="sm" className="bg-amber-600 text-white">Setup</Button></Link>
        </div>
      )}

      {/* Filters - like src OrderHistoryDialog */}
      <div className="bg-white border rounded-xl p-4 flex flex-wrap gap-3 items-end">
        <div>
          <label className="text-[10px] font-bold text-slate-500 uppercase">Status</label>
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="block mt-1 border rounded-lg px-2 py-1.5 text-xs">
            {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s === "all" ? "All" : RESTAURANT_ORDER_STATUS_LABELS[s as RestaurantOrderStatus]?.en || s}</option>)}
          </select>
        </div>
        <div>
          <label className="text-[10px] font-bold text-slate-500 uppercase">Payment</label>
          <select value={paymentFilter} onChange={(e) => { setPaymentFilter(e.target.value); setPage(1); }} className="block mt-1 border rounded-lg px-2 py-1.5 text-xs">
            {PAYMENT_OPTIONS.map((p) => <option key={p} value={p}>{p === "all" ? "All" : p}</option>)}
          </select>
        </div>
        <div>
          <label className="text-[10px] font-bold text-slate-500 uppercase">Service</label>
          <select value={serviceFilter} onChange={(e) => { setServiceFilter(e.target.value); setPage(1); }} className="block mt-1 border rounded-lg px-2 py-1.5 text-xs">
            {SERVICE_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s === "all" ? "All" : s === "dining" ? "Dine-In" : s === "takeaway" ? "Takeaway" : "Delivery"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[10px] font-bold text-slate-500 uppercase">
            {isEn ? "Date range" : "تاریخ"}
          </label>
          <select value={dateFilter} onChange={(e) => { setDateFilter(e.target.value); setPage(1); }} className="block mt-1 border rounded-lg px-2 py-1.5 text-xs">
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
            <option value="all">All</option>
          </select>
        </div>
        <div className="flex-1 min-w-[180px]">
          <label className="text-[10px] font-bold text-slate-500 uppercase">Search</label>
          <div className="relative mt-1">
            <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" />
            <Input placeholder="Order #, customer, table..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-8 h-8 text-xs" />
          </div>
        </div>
      </div>

      <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
        {isEn
          ? "Edit bill → POS with same menu flow; Send KOT saves edit + version, status back to Pending."
          : "بل ایڈٹ → POS؛ Send KOT پر ورژن + Pending۔"}
      </p>

      {/* Table - only full spinner on first load */}
      <div className="bg-white border rounded-xl overflow-hidden shadow-sm min-h-[200px]">
        {initialLoading && orders.length === 0 ? (
          <div className="py-16 flex justify-center"><Loader2 className="animate-spin text-blue-600" /></div>
        ) : paged.length === 0 ? (
          <div className="py-16 text-center text-slate-500 text-sm">{isEn ? "No orders found" : "کوئی آرڈر نہیں"}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-800 text-white">
                  <th className="p-3 font-bold">Order #</th>
                  <th className="p-3 font-bold">Date/Time</th>
                  <th className="p-3 font-bold">Customer</th>
                  <th className="p-3 font-bold">Table/Type</th>
                  <th className="p-3 font-bold">Items</th>
                  <th className="p-3 font-bold">Status</th>
                  <th className="p-3 font-bold">Payment</th>
                  <th className="p-3 font-bold text-right">Total</th>
                  <th className="p-3 font-bold text-right">Cost</th>
                  <th className="p-3 font-bold text-right">Profit</th>
                  <th className="p-3 font-bold text-center">Versions</th>
                  <th className="p-3 font-bold text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((o) => {
                  const st = o.restaurant_order_status || (o.status !== "draft" ? "settled" : "pending");
                  const pay = getPaymentStatus(o);
                  const canSettle = o.status === "draft" && canMarkPaidInHistory(st, o.status);
                  const cancelGate = canCancelRestaurantOrder({
                    orderStatus: st,
                    invoiceStatus: o.status,
                  });
                  const itemSummary =
                    o.invoice_items
                      ?.slice(0, 3)
                      .map(
                        (i) =>
                          `${i.quantity}x ${invoiceItemDisplayName(i.products?.name || "Item", i.packing_name)}`
                      )
                      .join(", ") || "-";
                  const cust = o.customer_name || o.parties?.name || "Walk-in";
                  return (
                    <tr key={o.id} className="border-b border-slate-100 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="p-3 font-mono font-bold text-blue-700">
                        <div>{o.order_number || o.id.slice(0, 8).toUpperCase()}</div>
                        {(o.is_edited || (o.edit_history?.length ?? 0) > 0) && (
                          <button
                            type="button"
                            onClick={() => openOrderHistory(o)}
                            className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-amber-100 text-amber-900 border border-amber-200 hover:bg-amber-200 cursor-pointer"
                            title={
                              isEn
                                ? `${o.edit_history?.length ?? 0} saved bill version(s) - click to view`
                                : `${o.edit_history?.length ?? 0} ورژن - دیکھنے کے لیے کلک`
                            }
                          >
                            {isEn ? "Edited" : "ایڈٹ شدہ"}
                            {(o.edit_history?.length ?? 0) > 0 ? ` · v${o.edit_history!.length}` : ""}
                          </button>
                        )}
                      </td>
                      <td className="p-3 text-slate-600 whitespace-nowrap">{fmtDate(o.created_at)}</td>
                      <td className="p-3 font-semibold">{cust}{o.customer_phone ? <div className="text-slate-400 block">{o.customer_phone}</div> : null}</td>
                      <td className="p-3">{o.tableName}</td>
                      <td className="p-3 text-slate-600 max-w-[160px] truncate" title={itemSummary}>{itemSummary}</td>
                      <td className="p-3">
                        {o.status === "draft" ? (
                          <select
                            value={st}
                            onChange={(e) => handleStatusChange(o, e.target.value as RestaurantOrderStatus)}
                            className={`text-[10px] font-bold rounded px-1.5 py-0.5 border ${RESTAURANT_ORDER_STATUS_LABELS[st]?.color || ""}`}
                          >
                            {ACTIVE_ORDER_STATUSES.map((s) => (
                              <option key={s} value={s}>{RESTAURANT_ORDER_STATUS_LABELS[s].en}</option>
                            ))}
                          </select>
                        ) : (
                          <div className={`px-2 py-0.5 rounded text-[10px] font-bold border ${RESTAURANT_ORDER_STATUS_LABELS.settled.color}`}>Completed</div>
                        )}
                      </td>
                      <td className="p-3">
                        <div className={`px-2 py-0.5 rounded text-[10px] font-bold ${PAYMENT_STATUS_LABELS[pay]?.color || ""}`}>
                          {PAYMENT_STATUS_LABELS[pay]?.en || pay}
                        </div>
                      </td>
                      <td className="p-3 text-right font-mono font-bold">Rs {Number(o.total_amount).toLocaleString()}</td>
                      <td className="p-3 text-right font-mono text-xs text-slate-500">
                        {o.cost_amount != null ? `Rs ${Number(o.cost_amount).toFixed(0)}` : "-"}
                      </td>
                      <td className={`p-3 text-right font-mono text-xs font-semibold ${
                        Number(o.profit_amount || 0) < 0 ? "text-red-600" : "text-emerald-700"
                      }`}>
                        {o.profit_amount != null ? `Rs ${Number(o.profit_amount).toFixed(0)}` : "-"}
                      </td>
                      <td className="p-3 text-center">
                        {(o.edit_history?.length ?? 0) > 0 ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-[10px] px-2 border-amber-200 text-amber-900"
                            onClick={() => openOrderHistory(o)}
                          >
                            {isEn ? `v${o.edit_history!.length}` : `${o.edit_history!.length} ورژن`}
                          </Button>
                        ) : (
                          <div className="text-slate-300">-</div>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center justify-center gap-1 flex-wrap">
                          {o.status === "draft" && (
                            <>
                              <Link href={`/dashboard/restaurant/pos?resumeInvoice=${o.id}`}>
                                <Button size="sm" variant="outline" className="h-7 text-[10px] px-2">
                                  {isEn ? "Edit bill" : "بل ایڈٹ"}
                                </Button>
                              </Link>
                              <Button size="sm" variant="outline" className="h-7 text-[10px] px-2" onClick={() => handleReprintKOT(o)}>
                                KOT
                              </Button>
                              <Button size="sm" variant="outline" className="h-7 text-[10px] px-2" onClick={() => handlePrintBill(o)} title="Print bill">
                                <Printer size={10} className="mr-0.5" /> Bill
                              </Button>
                              {(o.is_edited || (o.edit_history?.length ?? 0) > 0) && (
                                <>
                                  <Button size="sm" variant="outline" className="h-7 text-[10px] px-2" onClick={() => openOrderHistory(o)}>
                                    {isEn ? "History" : "تاریخ"}
                                  </Button>
                                  <Button size="sm" variant="outline" className="h-7 text-[10px] px-2" onClick={() => handleReprintRevised(o)}>
                                    {isEn ? "Revised" : "نیا بل"}
                                  </Button>
                                </>
                              )}
                              <Button
                                size="sm"
                                className={`h-7 text-[10px] px-2 text-white ${canSettle ? "bg-purple-600 hover:bg-purple-700" : "bg-slate-300"}`}
                                onClick={() => openSettle(o)}
                                disabled={!canSettle}
                                title={isEn ? "Settle / Mark paid" : "ادائیگی / سیٹل"}
                              >
                                <CreditCard size={10} className="mr-0.5" /> {isEn ? "Settle" : "ادائیگی"}
                              </Button>
                              {cancelGate.allowed && (
                              <Button size="sm" variant="outline" className="h-7 text-[10px] px-2 text-red-600" onClick={() => handleCancel(o)} title={cancelGate.phase === "before_prep" ? "Cancel before cooking" : "Cancel after ready (keep cost)"}>
                                <Ban size={10} />
                              </Button>
                              )}
                            </>
                          )}
                          {o.status !== "draft" && (
                            <>
                              {(o.edit_history?.length ?? 0) > 0 && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-[10px] px-2 border-amber-200"
                                  onClick={() => openOrderHistory(o)}
                                >
                                  {isEn ? "Versions" : "ورژن"}
                                </Button>
                              )}
                              <Button size="sm" variant="outline" className="h-7 text-[10px] px-2" onClick={() => handleReprintPaidReceipt(o)}>
                                <Printer size={10} className="mr-0.5" /> {isEn ? "Reprint" : "دوبارہ"}
                              </Button>
                              <a href={`/public/receipt/${o.id}`} target="_blank" rel="noopener noreferrer">
                                <Button size="sm" variant="outline" className="h-7 text-[10px] px-2">
                                  <ExternalLink size={10} className="mr-0.5" /> {isEn ? "Receipt" : "رسید"}
                                </Button>
                              </a>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-slate-600">
        <div>Total: {filtered.length} orders</div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={14} /></Button>
          <div>Page {page} of {totalPages}</div>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}><ChevronRight size={14} /></Button>
        </div>
      </div>

      <SettleOrderDialog
        open={!!settleOrder}
        order={settleOrder}
        onClose={() => setSettleOrder(null)}
        onSettled={() => {
          void loadOrdersRef.current({ silent: true });
        }}
        receiptSettings={receiptSettings}
        shopDetails={shopDetailsForPrint()}
      />

      <RestaurantBillEditHistoryModal
        open={historyOpen}
        title={
          historyOrder
            ? `Bill edits · #${historyOrder.order_number || historyOrder.id.slice(0, 8).toUpperCase()}`
            : "Bill edits"
        }
        onClose={() => {
          setHistoryOpen(false);
          setHistoryOrder(null);
        }}
        history={parseRestaurantEditHistory(historyOrder?.edit_history)}
        currentBill={
          historyOrder
            ? {
                total_amount: historyOrder.total_amount,
                discount: historyOrder.discount,
                tax_amount: historyOrder.tax_amount,
                paid_amount: historyOrder.paid_amount ?? undefined,
              }
            : null
        }
        currentItems={(historyOrder?.invoice_items || []).map((i) => ({
          name: i.products?.name
            ? i.packing_name
              ? `${i.products.name} (${i.packing_name})`
              : i.products.name
            : "Item",
          quantity: Number(i.quantity),
          unit_price: Number(i.unit_price),
        }))}
        language={isEn ? "en" : "ur"}
      />
    </div>
  );
}
