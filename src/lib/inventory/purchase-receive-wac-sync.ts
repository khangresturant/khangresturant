import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReceivePurchaseItem } from "@/lib/money/types";
import {
  incomingUnitFromPurchaseItem,
  storedUnitCost,
  weightedAverageUnitCost,
} from "@/lib/inventory/weighted-average-cost";

function bookQtyAdded(item: ReceivePurchaseItem): number {
  const received =
    Number(item.quantity ?? 0) + Number(item.bonus_quantity ?? 0);
  if (received <= 0) return 0;
  const packSize = Number(item.pack_size ?? 0);
  if (item.is_packing && packSize > 0) return received * packSize;
  return received;
}

function incomingBookUnitCost(item: ReceivePurchaseItem): number {
  const { effectiveUnit } = incomingUnitFromPurchaseItem(item);
  const packSize = Number(item.pack_size ?? 0);
  if (item.is_packing && packSize > 0) return effectiveUnit / packSize;
  return effectiveUnit;
}

/**
 * After receive RPC: fix book + pack WAC when legacy `receive_purchase` skipped blend.
 * Stock is already updated — only adjusts cost fields.
 */
export async function ensureBookWacAfterPurchaseReceive(
  supabase: SupabaseClient,
  shopId: string,
  items: ReceivePurchaseItem[]
): Promise<void> {
  if (!shopId || !items?.length) return;

  const byProduct = new Map<string, ReceivePurchaseItem[]>();
  for (const item of items) {
    if (!item.product_id) continue;
    const list = byProduct.get(item.product_id) ?? [];
    list.push(item);
    byProduct.set(item.product_id, list);
  }

  for (const [productId, lines] of byProduct) {
    const { data: prod, error: pErr } = await supabase
      .from("products")
      .select("id, current_stock, purchase_price_single")
      .eq("shop_id", shopId)
      .eq("id", productId)
      .maybeSingle();
    if (pErr) throw pErr;
    if (!prod) continue;

    const bookStockAfter = Number(prod.current_stock ?? 0);
    const totalAdd = lines.reduce((s, i) => s + bookQtyAdded(i), 0);
    let virtualBefore = Math.max(0, bookStockAfter - totalAdd);
    let bookWac = storedUnitCost(prod.purchase_price_single);

    for (const item of lines) {
      const addBook = bookQtyAdded(item);
      const inBook = incomingBookUnitCost(item);
      if (addBook <= 0 || inBook <= 0) continue;
      bookWac = weightedAverageUnitCost(virtualBefore, bookWac, addBook, inBook);
      virtualBefore += addBook;
    }

    if (bookWac > 0 && bookWac !== storedUnitCost(prod.purchase_price_single)) {
      const { error } = await supabase
        .from("products")
        .update({ purchase_price_single: bookWac })
        .eq("id", productId)
        .eq("shop_id", shopId);
      if (error) throw error;
    }

    for (const item of lines) {
      if (!item.variant_id) continue;
      const { effectiveQty, effectiveUnit } = incomingUnitFromPurchaseItem(item);
      if (effectiveQty <= 0 || effectiveUnit <= 0) continue;

      const { data: variant, error: vErr } = await supabase
        .from("product_variants")
        .select("id, stock_quantity, purchase_price")
        .eq("id", item.variant_id)
        .maybeSingle();
      if (vErr) throw vErr;
      if (!variant) continue;

      const varStockAfter = Number(variant.stock_quantity ?? 0);
      const varBefore = Math.max(0, varStockAfter - effectiveQty);
      const oldVar = storedUnitCost(variant.purchase_price);
      const newVar = weightedAverageUnitCost(
        varBefore,
        oldVar,
        effectiveQty,
        effectiveUnit
      );
      if (newVar > 0 && newVar !== oldVar) {
        const { error } = await supabase
          .from("product_variants")
          .update({ purchase_price: newVar })
          .eq("id", item.variant_id);
        if (error) throw error;
      }
    }
  }
}