/**
 * Purchase / book stock / recipe cost — one base unit per product (`products.unit`).
 * Packing variants (`product_variants.pack_size`, `is_packing`) convert purchase qty → base stock on receive.
 */

export type PurchaseConversionInput = {
  baseUnit?: string | null;
  packingName?: string | null;
  isPacking?: boolean;
  packSize?: number | null;
  quantity: number;
  bonusQty?: number;
  /** Price per purchase line unit (carton, kg, pcs, …). */
  purchaseUnitPrice: number;
  /** Landed cost per purchase unit (after line disc/tax + bonus spread). */
  landedPerPurchaseUnit?: number;
  receiveWarehouseLabel?: string | null;
};

export type PurchaseConversionSummary = {
  purchaseUnitLabel: string;
  bookUnitLabel: string;
  receivedPurchaseQty: number;
  baseStockDelta: number;
  costPerBookUnit: number;
  lines: string[];
};

export function fmtQty(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const r = Math.round(n * 10000) / 10000;
  return r % 1 === 0 ? String(r) : r.toFixed(4).replace(/\.?0+$/, "");
}

export function normUnit(u: string | null | undefined): string {
  const s = (u || "unit").trim();
  return s || "unit";
}

/** Common recipe UI: grams while stock book is kg. */
function recipeDisplayHint(bookUnit: string): string | null {
  const u = bookUnit.toLowerCase();
  if (u === "kg" || u === "kilogram") {
    return "Recipe me grams: 500 g = 0.5 kg book stock (recipe qty bhi kg me save hoti hai).";
  }
  if (u === "ltr" || u === "liter" || u === "litre") {
    return "Recipe me ml: 250 ml = 0.25 ltr book stock.";
  }
  return null;
}

export function summarizePurchaseUnitConversion(
  input: PurchaseConversionInput
): PurchaseConversionSummary {
  const bookUnit = normUnit(input.baseUnit);
  const received = Math.max(0, Number(input.quantity ?? 0) + Number(input.bonusQty ?? 0));
  const packSize = Number(input.packSize ?? 0);
  const isPacking = Boolean(input.isPacking) && packSize > 0;
  const landed =
    input.landedPerPurchaseUnit != null && Number.isFinite(input.landedPerPurchaseUnit)
      ? Number(input.landedPerPurchaseUnit)
      : Number(input.purchaseUnitPrice ?? 0);

  let purchaseUnitLabel: string;
  let baseStockDelta: number;
  let costPerBookUnit: number;

  if (isPacking) {
    const packLabel = (input.packingName || "Pack").trim();
    purchaseUnitLabel = `${packLabel} (×${fmtQty(packSize)} ${bookUnit})`;
    baseStockDelta = received * packSize;
    costPerBookUnit = packSize > 0 ? landed / packSize : landed;
  } else if (input.packingName) {
    purchaseUnitLabel = input.packingName.trim();
    baseStockDelta = received;
    costPerBookUnit = landed;
  } else {
    purchaseUnitLabel = bookUnit;
    baseStockDelta = received;
    costPerBookUnit = landed;
  }

  const lines: string[] = [];

  if (isPacking) {
    lines.push(
      `Purchase: ${fmtQty(received)} × ${purchaseUnitLabel} → book +${fmtQty(baseStockDelta)} ${bookUnit}`
    );
  } else {
    lines.push(`Purchase: ${fmtQty(received)} ${purchaseUnitLabel} → book +${fmtQty(baseStockDelta)} ${bookUnit}`);
  }

  lines.push(`Cost (book): Rs ${fmtQty(costPerBookUnit)} / ${bookUnit} (WAC on receive)`);

  const dest = (input.receiveWarehouseLabel || "").trim();
  if (dest) {
    lines.push(`Warehouse receive: ${fmtQty(baseStockDelta)} ${bookUnit} → ${dest}`);
  }

  lines.push(`Transfer kitchen/godown: same ${bookUnit} (no re-pack on move)`);

  const recipeHint = recipeDisplayHint(bookUnit);
  if (recipeHint) lines.push(recipeHint);

  return {
    purchaseUnitLabel,
    bookUnitLabel: bookUnit,
    receivedPurchaseQty: received,
    baseStockDelta,
    costPerBookUnit,
    lines,
  };
}

/** Purchase history / receipt: qty with packing + book equivalent. */
export function formatPurchaseLineQtyDisplay(opts: {
  quantity: number;
  bonusQty?: number;
  unit?: string | null;
  packingName?: string | null;
  isPacking?: boolean;
  packSize?: number | null;
}): string {
  const q = Number(opts.quantity ?? 0);
  const b = Number(opts.bonusQty ?? 0);
  const unit = normUnit(opts.unit);
  const packName = (opts.packingName || "").trim();
  const packSize = Number(opts.packSize ?? 0);
  const isPacking = Boolean(opts.isPacking) && packSize > 0;

  let main: string;
  if (packName) {
    main = `${fmtQty(q)} × ${packName}`;
    if (isPacking) {
      main += ` (= ${fmtQty(q * packSize)} ${unit} book)`;
    } else {
      main += ` (${unit})`;
    }
  } else {
    main = `${fmtQty(q)} ${unit}`;
  }
  if (b > 0) main += ` (+${fmtQty(b)} free)`;
  return main;
}

export function formatBookStockLabel(bookQty: number, bookUnit: string): string {
  return `${fmtQty(Math.max(0, bookQty))} ${normUnit(bookUnit)}`;
}

export function packingStockCountFromBook(
  bookQty: number,
  packSize: number | null | undefined,
  isPacking: boolean
): number {
  const book = Math.max(0, Number(bookQty ?? 0));
  const ps = Number(packSize ?? 0);
  if (isPacking && ps > 0) return Math.floor(book / ps);
  return book;
}

export function packingStockLabelFromBook(
  bookQty: number,
  bookUnit: string,
  packingName: string,
  packSize: number | null | undefined,
  isPacking: boolean
): string {
  const book = Number(bookQty ?? 0);
  const ps = Number(packSize ?? 0);
  const unit = normUnit(bookUnit);
  const name = packingName.trim() || "Pack";
  const secondary = `${fmtQty(book)} ${unit}`;
  if (isPacking && ps > 0) {
    const fullPacks = Math.floor(Math.abs(book) / ps) * (book < 0 ? -1 : 1);
    const remainder = Math.round((book - fullPacks * ps) * 1000) / 1000;
    let primary = `${fullPacks} ${name}`;
    if (Math.abs(remainder) > 0.001) {
      primary += ` + ${fmtQty(remainder)} ${unit}`;
    }
    return `${primary} · ${secondary}`;
  }
  return `${fmtQty(book)} ${name} · ${secondary}`;
}