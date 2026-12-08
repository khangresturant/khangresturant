/** Shared rules for dashboard / header stock notifications. */

export function productMinStockLevel(product: { min_stock_level?: number | null }): number {
  const n = Number(product.min_stock_level ?? 0);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

export function productCurrentStock(product: { current_stock?: number | null }): number {
  const n = Number(product.current_stock ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Low-stock alert: minimum reorder level is configured (> 0), stock is still positive but at/below minimum.
 * Excludes zero stock (out of stock) and items with no minimum (e.g. untracked menu dishes).
 */
export function isLowStockAlertProduct(product: {
  current_stock?: number | null;
  min_stock_level?: number | null;
}): boolean {
  const min = productMinStockLevel(product);
  const stock = productCurrentStock(product);
  return min > 0 && stock > 0 && stock <= min;
}

/** Tracked item completely out of stock (shown separately, not as a low-stock warning). */
export function isOutOfStockTrackedProduct(product: {
  current_stock?: number | null;
  min_stock_level?: number | null;
}): boolean {
  const min = productMinStockLevel(product);
  const stock = productCurrentStock(product);
  return min > 0 && stock <= 0;
}