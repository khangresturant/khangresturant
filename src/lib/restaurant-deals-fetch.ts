import type { SupabaseClient } from "@supabase/supabase-js";
import type { RestaurantDeal } from "@/lib/restaurant-deals";
import type { RestaurantDealItemRow } from "@/lib/restaurant-deal-slots";
import { isSupabaseMissingColumnError } from "@/lib/restaurant-ops";

const DEAL_ITEMS_SELECT_FULL =
  "id, deal_id, product_id, quantity, size_name, item_type, slot_label, allowed_product_ids";
const DEAL_ITEMS_SELECT_LEGACY =
  "id, deal_id, product_id, quantity, size_name, item_type";

async function selectRestaurantDealItems(
  supabase: SupabaseClient,
  filter: { shopDealIds?: Set<string>; dealIds?: string[] }
) {
  const build = (columns: string) => {
    let q = supabase.from("restaurant_deal_items").select(columns);
    if (filter.dealIds?.length) {
      q = q.in("deal_id", filter.dealIds);
    }
    return q;
  };

  let res = await build(DEAL_ITEMS_SELECT_FULL);
  if (res.error) {
    const msg = res.error.message || "";
    if (
      isSupabaseMissingColumnError(msg, "slot_label") ||
      isSupabaseMissingColumnError(msg, "allowed_product_ids")
    ) {
      res = await build(DEAL_ITEMS_SELECT_LEGACY);
    }
  }
  return res;
}

function isDealActiveFlag(v: unknown): boolean {
  if (v === false || v === 0 || v === "0") return false;
  return true;
}

/**
 * POS deals list — local mock SQLite does not support PostgREST embeds, so we join
 * restaurant_deal_items (and product names) in the client.
 */
export async function fetchRestaurantDealsForPos(
  supabase: SupabaseClient,
  shopId: string
): Promise<{ deals: RestaurantDeal[]; error: string | null }> {
  const [dealsRes, itemsRes] = await Promise.all([
    supabase.from("restaurant_deals").select("*").eq("shop_id", shopId).order("name"),
    selectRestaurantDealItems(supabase, {}),
  ]);

  if (dealsRes.error) {
    return { deals: [], error: dealsRes.error.message };
  }

  const activeDeals = (dealsRes.data || []).filter((d: { is_active?: unknown }) =>
    isDealActiveFlag(d.is_active)
  ) as RestaurantDeal[];

  const dealIds = new Set(activeDeals.map((d) => String(d.id)));
  const rawItems = ((itemsRes.data || []) as RestaurantDealItemRow[]).filter((it) =>
    dealIds.has(String((it as { deal_id?: string }).deal_id ?? ""))
  );

  const productIds = new Set<string>();
  for (const it of rawItems) {
    if (it.product_id) productIds.add(String(it.product_id));
  }

  const productNames: Record<string, string> = {};
  if (productIds.size > 0) {
    const { data: prods } = await supabase
      .from("products")
      .select("id, name")
      .eq("shop_id", shopId)
      .in("id", [...productIds]);
    for (const p of prods || []) {
      productNames[String((p as { id: string }).id)] = String((p as { name: string }).name || "");
    }
  }

  const itemsByDeal = new Map<string, RestaurantDealItemRow[]>();
  for (const raw of rawItems) {
    const dealId = String((raw as { deal_id?: string }).deal_id || "");
    if (!dealId) continue;
    const row: RestaurantDealItemRow = {
      ...raw,
      products:
        raw.product_id && productNames[String(raw.product_id)]
          ? { name: productNames[String(raw.product_id)]! }
          : null,
    };
    const list = itemsByDeal.get(dealId) || [];
    list.push(row);
    itemsByDeal.set(dealId, list);
  }

  const deals = activeDeals.map((d) => ({
    ...d,
    restaurant_deal_items: itemsByDeal.get(String(d.id)) || [],
  }));

  return {
    deals,
    error: itemsRes.error?.message ?? null,
  };
}

/** Stock / COGS — load deals by id with items joined (works on local SQLite). */
export async function fetchRestaurantDealsByIds(
  supabase: SupabaseClient,
  dealIds: string[]
): Promise<RestaurantDeal[]> {
  const ids = [...new Set(dealIds.map(String).filter(Boolean))];
  if (!ids.length) return [];

  const [dealsRes, itemsRes] = await Promise.all([
    supabase.from("restaurant_deals").select("*").in("id", ids),
    selectRestaurantDealItems(supabase, { dealIds: ids }),
  ]);

  if (dealsRes.error || !dealsRes.data?.length) return [];

  const rawItems = (itemsRes.data || []) as RestaurantDealItemRow[];
  const itemsByDeal = new Map<string, RestaurantDealItemRow[]>();
  for (const raw of rawItems) {
    const dealId = String((raw as { deal_id?: string }).deal_id || "");
    if (!dealId) continue;
    const list = itemsByDeal.get(dealId) || [];
    list.push(raw);
    itemsByDeal.set(dealId, list);
  }

  return (dealsRes.data as RestaurantDeal[]).map((d) => ({
    ...d,
    restaurant_deal_items: itemsByDeal.get(String(d.id)) || [],
  }));
}