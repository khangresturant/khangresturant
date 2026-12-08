/** Shared cart line comparison for Restaurant POS (invoice sync / KOT baseline). */

export type PosCartLineComparable = {
  cartItemId?: string;
  productId: string;
  price: number;
  quantity: number;
  menuSizeId?: string | null;
  sizeLabel?: string;
  remarks?: string;
  isDeal?: boolean;
  dealMeta?: string | null;
};

export function posCartLineGroupKey(item: PosCartLineComparable): string {
  if (item.isDeal || (item.dealMeta || "").includes("DEAL_ID:")) {
    return `deal:${item.dealMeta || item.cartItemId || item.productId}:${item.price}`;
  }
  return `${item.productId}:${item.price}:${item.menuSizeId || ""}:${item.sizeLabel || ""}`;
}

export function posCartDiffersFromBaseline(
  live: PosCartLineComparable[],
  baseline: PosCartLineComparable[]
): boolean {
  if (live.length !== baseline.length) return true;
  const keys = new Set([...live, ...baseline].map(posCartLineGroupKey));
  for (const key of keys) {
    const qty = (rows: PosCartLineComparable[]) =>
      rows
        .filter((i) => posCartLineGroupKey(i) === key)
        .reduce((s, i) => s + i.quantity, 0);
    if (qty(live) !== qty(baseline)) return true;
  }
  return false;
}

/** True when kitchen should receive an update (qty/price/size or chef remarks). */
export function posCartNeedsKotSend(
  live: PosCartLineComparable[],
  baseline: PosCartLineComparable[]
): boolean {
  if (posCartDiffersFromBaseline(live, baseline)) return true;
  const baseById = new Map(
    baseline.filter((b) => b.cartItemId).map((b) => [String(b.cartItemId), b])
  );
  for (const c of live) {
    const id = c.cartItemId ? String(c.cartItemId) : "";
    if (!id) continue;
    const prev = baseById.get(id);
    if (prev && (c.remarks || "").trim() !== (prev.remarks || "").trim()) return true;
  }
  return false;
}