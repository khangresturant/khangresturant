# Restaurant menu sizes (catalog contract)

All POS / deals / COGS code should use `@/lib/restaurant-menu-sizes-catalog` instead of ad-hoc queries.

## Rules

1. **One bulk load per shop** where possible (`queryShopMenuSizes` / `fetchRestaurantMenuSizesCatalog`).
2. **Per-product cache**
   - `undefined` → not loaded yet (spinner allowed)
   - `[]` → loaded, no sizes (show base price)
   - Never leave `undefined` after load finishes — use `sealSizesCacheForProducts`.
3. **Availability** — use `isMenuSizeRowAvailable` / `normalizeRestaurantMenuSizeRows` (handles `true`, `1`, SQLite quirks). Do not rely on `.eq("is_available", true)` alone.
4. **After menu admin edits** — call `notifyRestaurantMenuSizesChanged(shopId)` so POS refreshes via `RESTAURANT_MENU_SIZES_CHANGED_EVENT`.

## Entry points

| Area | API |
|------|-----|
| POS | `loadData` + `sizesCache`, listen for change event |
| Deal modal | `preloadedMenuSizes` from POS or `fetchRestaurantMenuSizesCatalog` |
| Deals admin | `fetchRestaurantMenuSizesCatalog` |
| Hooks | `useRestaurantMenuSizesCatalog(shopId)` |

## Where sizes live

- **Database:** `restaurant_menu_sizes` (per product: `size_name`, `price`, `sort_order`).
- **Admin:** Restaurant → **Menu** → open item → **Sizes** panel.
- **Full Flame9 pizza menu:** `npx tsx scripts/seed-flame9-full-menu.ts` (products + sizes + recipes).
- **POS display:** items **with** rows in `restaurant_menu_sizes` show size chips; items **without** show **Base · Standard** at `sale_price_single`.
- **Local bootstrap:** `mergeFlame9CatalogMenuSizes()` in `seed.ts` fills missing sizes when catalog products already exist in SQLite.