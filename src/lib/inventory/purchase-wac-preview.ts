import {
  summarizePurchaseUnitConversion,
  type PurchaseConversionSummary,
} from "@/lib/inventory/purchase-unit-conversion";
import {
  incomingUnitFromPurchaseItem,
  storedUnitCost,
  weightedAverageUnitCost,
} from "@/lib/inventory/weighted-average-cost";
import type { ReceivePurchaseItem } from "@/lib/money/types";

export type PurchaseLineWacPreview = {
  conversion: PurchaseConversionSummary;
  /** WAC per purchase line unit (pack/carton) after this receive. */
  nextWacPerPurchaseUnit: number;
  /** WAC per book/base unit after this receive. */
  nextWacPerBookUnit: number;
  bookStockBefore: number;
  bookStockAfter: number;
  bookStockAdd: number;
};

type VariantMeta = {
  is_packing?: boolean | null;
  pack_size?: number | null;
  packing_name?: string | null;
  purchase_price?: number | null;
};

type ProductMeta = {
  unit?: string | null;
  current_stock?: number | null;
  purchase_price_single?: number | null;
};

/** Project WAC after receive — matches `applyPurchaseLineStockWac` / atomic_receive_purchase. */
export function previewPurchaseLineWac(
  line: Pick<
    ReceivePurchaseItem,
    | "quantity"
    | "bonus_quantity"
    | "purchase_price"
    | "landed_unit_cost"
    | "discount_amount"
    | "is_packing"
    | "pack_size"
    | "variant_id"
  >,
  product: ProductMeta,
  variant?: VariantMeta | null
): PurchaseLineWacPreview | null {
  const item: ReceivePurchaseItem = {
    product_id: "",
    quantity: Number(line.quantity ?? 0),
    bonus_quantity: Number(line.bonus_quantity ?? 0),
    purchase_price: Number(line.purchase_price ?? 0),
    landed_unit_cost: line.landed_unit_cost,
    discount_amount: Number(line.discount_amount ?? 0),
    is_packing: !!line.is_packing || (!!variant?.is_packing && Number(variant?.pack_size) > 0),
    pack_size: line.pack_size ?? variant?.pack_size ?? null,
    variant_id: line.variant_id,
  };

  const { effectiveQty, effectiveUnit } = incomingUnitFromPurchaseItem(item);
  if (effectiveQty <= 0) return null;

  const packSize = Number(item.pack_size ?? 0);
  const isPacking = Boolean(item.is_packing) && packSize > 0;
  const bookBefore = Number(product.current_stock ?? 0);
  const bookWacBefore = storedUnitCost(product.purchase_price_single);

  const conversion = summarizePurchaseUnitConversion({
    baseUnit: product.unit,
    packingName: variant?.packing_name ?? undefined,
    isPacking,
    packSize: item.pack_size,
    quantity: item.quantity,
    bonusQty: item.bonus_quantity,
    purchaseUnitPrice: item.purchase_price,
    landedPerPurchaseUnit: effectiveUnit,
  });

  let nextWacPerBookUnit: number;
  let nextWacPerPurchaseUnit: number;

  if (item.variant_id && isPacking) {
    const pricePerBase = effectiveUnit / packSize;
    const addBase = effectiveQty * packSize;
    nextWacPerBookUnit = weightedAverageUnitCost(
      bookBefore,
      bookWacBefore,
      addBase,
      pricePerBase
    );
    nextWacPerPurchaseUnit = nextWacPerBookUnit * packSize;
  } else if (item.variant_id && !isPacking) {
    nextWacPerPurchaseUnit = effectiveUnit;
    nextWacPerBookUnit = bookWacBefore;
  } else {
    nextWacPerBookUnit = weightedAverageUnitCost(
      bookBefore,
      bookWacBefore,
      effectiveQty,
      effectiveUnit
    );
    nextWacPerPurchaseUnit = isPacking
      ? nextWacPerBookUnit * packSize
      : nextWacPerBookUnit;
  }

  const bookAdd = conversion.baseStockDelta;
  return {
    conversion,
    nextWacPerPurchaseUnit,
    nextWacPerBookUnit,
    bookStockBefore: bookBefore,
    bookStockAfter: bookBefore + bookAdd,
    bookStockAdd: bookAdd,
  };
}

export type PurchaseCartWacLine = {
  productId: string;
  variantId?: string;
  name: string;
  quantity?: number;
  bonusQty?: number;
  purchasePrice?: number;
  discount?: number;
  discountType?: string;
  taxPercent?: number;
  taxType?: string;
};

export type PurchaseWacProductMeta = ProductMeta & {
  id: string;
  name?: string;
  product_variants?: (VariantMeta & { id: string })[];
};

/** Landed cost per purchase unit (line disc/tax + bonus spread) — matches purchase save payload. */
export function landedUnitFromPurchaseCartLine(item: PurchaseCartWacLine): number {
  const q = item.quantity || 1;
  const b = item.bonusQty || 0;
  const p = item.purchasePrice || 0;
  const lineGross = p * q;
  const lineDisc =
    item.discountType === "percentage"
      ? (lineGross * (item.discount || 0)) / 100
      : item.discount || 0;
  const netBeforeTax = Math.max(0, lineGross - lineDisc);
  const taxVal = item.taxPercent || 0;
  const lineTax = item.taxType === "flat" ? taxVal : netBeforeTax * (taxVal / 100);
  const lineLandedTotal = netBeforeTax + lineTax;
  const receivedUnits = q + b;
  return receivedUnits > 0
    ? Math.round((lineLandedTotal / receivedUnits) * 10000) / 10000
    : p;
}

function formatWacRs(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 1) return n.toFixed(2);
  return n.toFixed(4).replace(/\.?0+$/, "") || "0";
}

/** Toast copy after purchase finalize — pack rate + updated book (base) WAC. */
export function formatPurchaseFinalizeWacMessage(
  cart: PurchaseCartWacLine[],
  products: PurchaseWacProductMeta[],
  opts?: { maxLines?: number; stockTo?: string | null; updated?: boolean }
): { title: string; description: string } {
  const maxLines = opts?.maxLines ?? 6;
  const lines: string[] = [];

  for (const item of cart) {
    const parentProd = products.find((p) => p.id === item.productId);
    if (!parentProd) continue;
    const variantMeta = item.variantId
      ? parentProd.product_variants?.find((v) => v.id === item.variantId)
      : undefined;
    const packSize = Number(variantMeta?.pack_size ?? 0);
    const isPacking = Boolean(variantMeta?.is_packing) && packSize > 0;
    const landed = landedUnitFromPurchaseCartLine(item);
    const preview = previewPurchaseLineWac(
      {
        quantity: item.quantity || 1,
        bonus_quantity: item.bonusQty || 0,
        purchase_price: item.purchasePrice || 0,
        landed_unit_cost: landed,
        discount_amount: 0,
        is_packing: isPacking,
        pack_size: isPacking ? packSize : variantMeta?.pack_size,
        variant_id: item.variantId,
      },
      parentProd,
      variantMeta
    );
    if (!preview) continue;

    const bookUnit = preview.conversion.bookUnitLabel;
    const bookWac = formatWacRs(preview.nextWacPerBookUnit);
    if (isPacking) {
      const packLabel = (variantMeta?.packing_name || "pack").trim();
      const packWac = formatWacRs(preview.nextWacPerPurchaseUnit);
      lines.push(
        `${item.name}: Rs ${bookWac} / ${bookUnit} (book) · Rs ${packWac} / ${packLabel} (pack)`
      );
    } else {
      lines.push(`${item.name}: Rs ${bookWac} / ${bookUnit} (book WAC)`);
    }
  }

  const extra = lines.length > maxLines ? lines.length - maxLines : 0;
  const shown = lines.slice(0, maxLines);
  const wacBlock =
    shown.length > 0
      ? shown.join("\n") + (extra > 0 ? `\n+${extra} more item(s)` : "")
      : "Stock updated.";

  const verb = opts?.updated ? "updated" : "saved";
  const dest = opts?.stockTo?.trim();
  const title = dest
    ? `Purchase ${verb} → ${dest}`
    : `Purchase ${verb} — stock & WAC updated`;

  const description = `${wacBlock}\n\nIngredient/warehouse values use book qty × book WAC.`;

  return { title, description };
}