/**
 * Restaurant menu sizes — single source of truth for load/normalize/cache.
 *
 * Contract for POS UI:
 * - `undefined` in a product cache entry → not loaded yet (may show spinner)
 * - `[]` → loaded, item has no configured sizes (show base price / quick-add)
 * - Always call `sealSizesCacheForProducts` after a bulk load so nothing stays stuck on undefined
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { MenuSize } from "@/lib/restaurant-deals";
import type { MenuSizePriceRow } from "@/lib/restaurant-deal-cost-lines";

export const RESTAURANT_MENU_SIZES_CHANGED_EVENT = "restaurant-menu-sizes-changed";

/** POS / customize — includes crust + variant when present */
export const RESTAURANT_MENU_SIZE_SELECT_FULL =
  "id, product_id, size_name, size_description, price, is_available, crust_options, variant_label, sort_order";

/** Deals / pricing */
export const RESTAURANT_MENU_SIZE_SELECT_PRICING =
  "id, product_id, size_name, price, is_available";

export type RestaurantMenuSizesCatalog = {
  rows: MenuSize[];
  byProductId: Record<string, MenuSize[]>;
  priceRows: MenuSizePriceRow[];
};

const emptyCatalog = (): RestaurantMenuSizesCatalog => ({
  rows: [],
  byProductId: {},
  priceRows: [],
});

const catalogMemoryCache = new Map<string, RestaurantMenuSizesCatalog>();

export function invalidateRestaurantMenuSizesCatalog(shopId?: string): void {
  if (shopId) catalogMemoryCache.delete(shopId);
  else catalogMemoryCache.clear();
}

export function notifyRestaurantMenuSizesChanged(shopId: string): void {
  invalidateRestaurantMenuSizesCatalog(shopId);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(RESTAURANT_MENU_SIZES_CHANGED_EVENT, { detail: { shopId } })
    );
  }
}

/** SQLite / Supabase may store booleans as true, 1, or "true". */
export function isMenuSizeRowAvailable(row: { is_available?: unknown }): boolean {
  const v = row.is_available;
  if (v === false || v === 0 || v === "0") return false;
  return true;
}

export function normalizeRestaurantMenuSizeRows(
  rows: unknown[] | null | undefined
): MenuSize[] {
  return (rows || [])
    .filter((s) => s && isMenuSizeRowAvailable(s as { is_available?: unknown }))
    .map((s: any) => ({
      id: String(s.id),
      product_id: String(s.product_id),
      size_name: String(s.size_name || "").trim(),
      size_description: s.size_description ?? null,
      price: Number(s.price) || 0,
      is_available: true,
      sort_order: Number(s.sort_order) || 0,
      ...(s.crust_options != null ? { crust_options: s.crust_options } : {}),
      ...(s.variant_label != null ? { variant_label: s.variant_label } : {}),
    }))
    .filter((s) => s.product_id && s.size_name)
    .sort(
      (a, b) =>
        a.sort_order - b.sort_order ||
        a.size_name.localeCompare(b.size_name)
    );
}

export function groupMenuSizesByProductId(
  rows: MenuSize[]
): Record<string, MenuSize[]> {
  const byProduct: Record<string, MenuSize[]> = {};
  for (const row of rows) {
    (byProduct[row.product_id] ||= []).push(row);
  }
  return byProduct;
}

export function menuSizeRowsToPriceRows(rows: MenuSize[]): MenuSizePriceRow[] {
  return rows.map((s) => ({
    id: s.id,
    product_id: s.product_id,
    size_name: s.size_name,
    price: s.price,
    is_available: true,
  }));
}

export function rowsToMenuSizePriceRows(
  raw: unknown[] | null | undefined
): MenuSizePriceRow[] {
  return menuSizeRowsToPriceRows(normalizeRestaurantMenuSizeRows(raw));
}

/**
 * Ensures every product id has a cache entry ([] = no sizes). Prevents eternal “loading”.
 */
export function sealSizesCacheForProducts(
  productIds: string[],
  byProduct: Record<string, MenuSize[]>
): Record<string, MenuSize[]> {
  const next: Record<string, MenuSize[]> = { ...byProduct };
  for (const id of productIds) {
    if (next[id] === undefined) next[id] = [];
  }
  return next;
}

export function buildMenuSizesCatalog(
  rawRows: unknown[] | null | undefined,
  productIdsToSeal?: string[]
): RestaurantMenuSizesCatalog {
  const rows = normalizeRestaurantMenuSizeRows(rawRows);
  let byProductId = groupMenuSizesByProductId(rows);
  if (productIdsToSeal?.length) {
    byProductId = sealSizesCacheForProducts(productIdsToSeal, byProductId);
  }
  return {
    rows,
    byProductId,
    priceRows: menuSizeRowsToPriceRows(rows),
  };
}

export function queryShopMenuSizes(
  supabase: SupabaseClient,
  shopId: string,
  select = RESTAURANT_MENU_SIZE_SELECT_FULL
) {
  return supabase
    .from("restaurant_menu_sizes")
    .select(select)
    .eq("shop_id", shopId)
    .order("sort_order", { ascending: true });
}

export function queryProductMenuSizes(
  supabase: SupabaseClient,
  shopId: string,
  productId: string,
  select = RESTAURANT_MENU_SIZE_SELECT_FULL
) {
  return supabase
    .from("restaurant_menu_sizes")
    .select(select)
    .eq("shop_id", shopId)
    .eq("product_id", productId)
    .order("sort_order", { ascending: true });
}

/** After a bulk load elsewhere, warm the shared session cache (no extra network). */
export function setRestaurantMenuSizesCatalogCache(
  shopId: string,
  catalog: RestaurantMenuSizesCatalog
): void {
  catalogMemoryCache.set(shopId, catalog);
}

export async function fetchRestaurantMenuSizesCatalog(
  supabase: SupabaseClient,
  shopId: string,
  options?: { bypassCache?: boolean; productIdsToSeal?: string[]; select?: string }
): Promise<{ catalog: RestaurantMenuSizesCatalog; error: Error | null }> {
  if (!shopId) {
    return { catalog: emptyCatalog(), error: null };
  }
  if (!options?.bypassCache) {
    const hit = catalogMemoryCache.get(shopId);
    if (hit) {
      if (options?.productIdsToSeal?.length) {
        return {
          catalog: {
            ...hit,
            byProductId: sealSizesCacheForProducts(
              options.productIdsToSeal,
              hit.byProductId
            ),
          },
          error: null,
        };
      }
      return { catalog: hit, error: null };
    }
  }

  const { data, error } = await queryShopMenuSizes(
    supabase,
    shopId,
    options?.select ?? RESTAURANT_MENU_SIZE_SELECT_FULL
  );
  if (error) {
    return { catalog: emptyCatalog(), error: new Error(error.message) };
  }

  const catalog = buildMenuSizesCatalog(data, options?.productIdsToSeal);
  catalogMemoryCache.set(shopId, catalog);
  return { catalog, error: null };
}

/** Beverage / dessert categories: POS uses base price, no size spinner. */
export function restaurantPosQuickTapCategory(categoryName: string): boolean {
  const cat = categoryName.toLowerCase();
  return cat.includes("bever") || cat.includes("dess");
}