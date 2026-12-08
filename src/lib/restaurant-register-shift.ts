import type { SupabaseClient } from "@supabase/supabase-js";
import { formatAppError } from "@/lib/errors/format-app-error";

/**
 * Restaurant shift / register-session feature — disabled for this deployment.
 * POS, billing, and transfers work without opening a shift; shift tab and bar stay off.
 */
export const RESTAURANT_SHIFT_SYSTEM_ENABLED = false;

export const RESTAURANT_SHIFT_SESSION_TYPE = "RESTAURANT_SHIFT";

export type RegisterSessionRow = {
  id: string;
  shop_id: string | null;
  user_id: string | null;
  session_type: string | null;
  opening_balance: number | null;
  closing_balance: number | null;
  status: string | null;
  opened_at: string | null;
  closed_at: string | null;
};

export type RestaurantShiftStats = {
  orderCount: number;
  paidOrderCount: number;
  grossSales: number;
  cashSales: number;
  cardSales: number;
  bankSales: number;
  onlineSales: number;
  creditSales: number;
  expenses: number;
  purchases: number;
  khataIn: number;
  expectedCashInDrawer: number;
};

function isOpenStatus(status: string | null | undefined): boolean {
  return String(status || "").toLowerCase() === "open";
}

/** Shop-wide open register session (restaurant + legacy daybook). */
export async function fetchOpenRegisterSession(
  supabase: SupabaseClient,
  shopId: string
): Promise<RegisterSessionRow | null> {
  const { data, error } = await supabase
    .from("register_sessions")
    .select("*")
    .eq("shop_id", shopId)
    .order("opened_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  const rows = (data || []) as RegisterSessionRow[];
  return rows.find((r) => isOpenStatus(r.status)) ?? null;
}

export async function fetchRestaurantShiftHistory(
  supabase: SupabaseClient,
  shopId: string,
  limit = 60
): Promise<RegisterSessionRow[]> {
  const { data, error } = await supabase
    .from("register_sessions")
    .select("*")
    .eq("shop_id", shopId)
    .order("opened_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data || []) as RegisterSessionRow[];
}

export async function openRestaurantShift(
  supabase: SupabaseClient,
  opts: {
    shopId: string;
    userId: string | null;
    openingFloat: number;
    shiftLabel?: string;
  }
): Promise<RegisterSessionRow> {
  const existing = await fetchOpenRegisterSession(supabase, opts.shopId);
  if (existing) {
    throw new Error(
      "A shift is already open. Close it before starting a new one."
    );
  }
  const sessionType = opts.shiftLabel?.trim()
    ? `${RESTAURANT_SHIFT_SESSION_TYPE}:${opts.shiftLabel.trim()}`
    : RESTAURANT_SHIFT_SESSION_TYPE;

  const { data, error } = await supabase
    .from("register_sessions")
    .insert({
      shop_id: opts.shopId,
      user_id: opts.userId,
      opening_balance: Math.max(0, Number(opts.openingFloat) || 0),
      status: "open",
      session_type: sessionType,
      opened_at: new Date().toISOString(),
    })
    .select()
    .single();
  if (error) throw new Error(formatAppError(error));
  return data as RegisterSessionRow;
}

export async function closeRestaurantShift(
  supabase: SupabaseClient,
  opts: {
    sessionId: string;
    closingBalance: number;
    /** Drawer expected cash (for GL shortage trigger + audit). */
    expectedClosingBalance?: number;
  }
): Promise<void> {
  const closing = Math.max(0, Number(opts.closingBalance) || 0);
  const patch: Record<string, string | number> = {
    closing_balance: closing,
    closed_at: new Date().toISOString(),
    status: "closed",
  };
  if (opts.expectedClosingBalance != null && Number.isFinite(opts.expectedClosingBalance)) {
    patch.expected_closing_balance = Math.max(0, Number(opts.expectedClosingBalance));
  }

  let { data, error } = await supabase
    .from("register_sessions")
    .update(patch)
    .eq("id", opts.sessionId)
    .select("id")
    .maybeSingle();

  if (
    error &&
    patch.expected_closing_balance !== undefined &&
    /expected_closing_balance/i.test(formatAppError(error))
  ) {
    const { expected_closing_balance: _drop, ...fallback } = patch;
    ({ data, error } = await supabase
      .from("register_sessions")
      .update(fallback)
      .eq("id", opts.sessionId)
      .select("id")
      .maybeSingle());
  }

  if (error) throw new Error(formatAppError(error));
  if (!data?.id) {
    throw new Error(
      "Shift was not closed — no row updated (permission or session already closed)."
    );
  }
}

/** Sales & cash summary for one register session (restaurant-heavy shops). */
export async function loadRestaurantShiftStats(
  supabase: SupabaseClient,
  shopId: string,
  session: RegisterSessionRow
): Promise<RestaurantShiftStats> {
  const sessionStart = session.opened_at || new Date(0).toISOString();

  const [invRes, expRes, poRes, khataRes] = await Promise.all([
    supabase
      .from("invoices")
      .select(
        "id, total_amount, paid_amount, status, payment_mode, register_session_id, created_at, service_type, restaurant_order_status"
      )
      .eq("shop_id", shopId)
      .eq("is_voided", false)
      .eq("register_session_id", session.id),
    supabase
      .from("expenses")
      .select("amount, register_session_id, created_at")
      .eq("shop_id", shopId)
      .gte("created_at", sessionStart),
    supabase
      .from("purchase_orders")
      .select("paid_amount, payment_mode, created_at")
      .eq("shop_id", shopId)
      .neq("payment_mode", "credit")
      .gt("paid_amount", 0)
      .gte("created_at", sessionStart)
      .eq("is_voided", false),
    supabase
      .from("credit_transactions")
      .select("amount, transaction_type, created_at")
      .eq("shop_id", shopId)
      .eq("transaction_type", "payment")
      .gte("created_at", sessionStart),
  ]);

  if (invRes.error) throw invRes.error;

  const invoices = (invRes.data || []).filter(
    (inv: {
      register_session_id: string | null;
      service_type?: string | null;
      restaurant_order_status?: string | null;
    }) =>
      inv.register_session_id === session.id ||
      inv.service_type != null ||
      inv.restaurant_order_status != null
  );

  let grossSales = 0;
  let cashSales = 0;
  let cardSales = 0;
  let bankSales = 0;
  let onlineSales = 0;
  let creditSales = 0;
  let paidOrderCount = 0;

  for (const inv of invoices) {
    const status = String((inv as { status: string }).status || "");
    if (status === "draft") continue;
    paidOrderCount += 1;
    const paid = Number((inv as { paid_amount: number }).paid_amount || 0);
    const total = Number((inv as { total_amount: number }).total_amount || 0);
    grossSales += total;
    const mode = String((inv as { payment_mode: string }).payment_mode || "cash");
    if (mode === "cash") cashSales += paid || total;
    else if (mode === "card") cardSales += paid || total;
    else if (mode === "bank") bankSales += paid || total;
    else if (mode === "online") onlineSales += paid || total;
    else if (mode === "credit") {
      creditSales += total;
      if (paid > 0) cashSales += paid;
    } else cashSales += paid || total;
  }

  const expenses = (expRes.data || [])
    .filter(
      (e: { register_session_id: string | null }) =>
        e.register_session_id === session.id || e.register_session_id == null
    )
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const purchases = (poRes.data || []).reduce(
    (s, p) => s + Number(p.paid_amount || 0),
    0
  );
  const khataIn = (khataRes.data || []).reduce(
    (s, k) => s + Number(k.amount || 0),
    0
  );

  const opening = Number(session.opening_balance || 0);
  const expectedCashInDrawer = Math.max(
    0,
    opening + cashSales + khataIn - expenses - purchases
  );

  return {
    orderCount: invoices.length,
    paidOrderCount,
    grossSales,
    cashSales,
    cardSales,
    bankSales,
    onlineSales,
    creditSales,
    expenses,
    purchases,
    khataIn,
    expectedCashInDrawer,
  };
}

export async function resolveLiveRegisterSessionId(
  supabase: SupabaseClient,
  sessionId: string | null | undefined
): Promise<string | null> {
  if (!sessionId) return null;
  const { data, error } = await supabase
    .from("register_sessions")
    .select("id, status")
    .eq("id", sessionId)
    .maybeSingle();
  if (error || !data?.id) return null;
  return isOpenStatus(data.status) ? String(data.id) : null;
}

export function explainRestaurantKotError(message: string, isEn: boolean): string {
  const msg = String(message || "").trim();
  if (!msg) return isEn ? "Unknown error" : "نامعلوم خرابی";
  if (/register_sessions|foreign key.*register/i.test(msg)) {
    return isEn
      ? "Shift session invalid — open a new shift, refresh the page, try again."
      : "شفٹ خراب — نئی شفٹ کھولیں، ریفریش کریں۔";
  }
  if (/too long|22001|value too long/i.test(msg)) {
    return isEn
      ? `${msg} (deal line — run DB migration 20261227_invoice_deal_packing_text.sql)`
      : `${msg} (ڈیل — migration 20261227)`;
  }
  if (/No items on bill/i.test(msg)) {
    return isEn
      ? "Bill lines did not save before KOT — retry after refresh; if deal, update app from latest flame9 build."
      : "بل لائنز save نہیں ہوئیں — ریفریش کر کے دوبارہ KOT بھیجیں۔";
  }
  return msg;
}

export function restaurantShiftRequiredMessage(isEn: boolean): string {
  return isEn
    ? "Open a shift first — tap Start shift on the bar above."
    : "پہلے شفٹ کھولیں — اوپر Start shift دبائیں۔";
}

export function restaurantShiftClosedMessage(isEn: boolean): string {
  return isEn
    ? "Shift was closed. POS and Billing Desk are locked until a new shift starts."
    : "شفٹ بند ہو گئی۔ نئی شفٹ تک POS اور بلنگ بند ہیں۔";
}

export function formatShiftSessionLabel(session: RegisterSessionRow): string {
  const t = session.session_type || "SHIFT";
  if (t.startsWith(RESTAURANT_SHIFT_SESSION_TYPE)) {
    const tail = t.slice(RESTAURANT_SHIFT_SESSION_TYPE.length).replace(/^:/, "");
    return tail ? `Restaurant · ${tail}` : "Restaurant shift";
  }
  if (t === "DAILY") return "Daybook (daily)";
  return t;
}