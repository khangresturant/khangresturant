import { storedUnitCost } from "@/lib/inventory/weighted-average-cost";

type PackVariant = {
  purchase_price?: number | null;
  is_packing?: boolean | null;
  pack_size?: number | null;
};

type ProductCost = {
  purchase_price_single?: number | null;
};

/** Default purchase line rate: last WAC/pack price, not stale 0 from product setup. */
export function defaultLinePurchasePrice(
  product: ProductCost,
  variant?: PackVariant | null
): number {
  const vPrice = storedUnitCost(variant?.purchase_price);
  if (vPrice > 0) return vPrice;

  const book = storedUnitCost(product.purchase_price_single);
  const packSize = Number(variant?.pack_size ?? 0);
  const isPacking = Boolean(variant?.is_packing) && packSize > 0;

  if (book > 0 && isPacking) {
    return Math.round(book * packSize * 10000) / 10000;
  }
  if (book > 0) return book;
  return 0;
}

/** When switching variant, keep user-typed rate if catalog still has 0. */
export function mergeLinePurchasePrice(
  currentLinePrice: number,
  product: ProductCost,
  variant?: PackVariant | null
): number {
  const next = defaultLinePurchasePrice(product, variant);
  if (next > 0) return next;
  const cur = Number(currentLinePrice ?? 0);
  return cur > 0 ? cur : 0;
}