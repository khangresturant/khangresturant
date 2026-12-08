import {
  fmtQty,
  normUnit,
} from "@/lib/inventory/purchase-unit-conversion";

export type IngredientPackingVariant = {
  packing_name: string;
  pack_size: number | null;
  is_packing: boolean | null;
  purchase_price?: number | null;
};

function positiveCost(n: number | null | undefined): number {
  const v = Number(n ?? 0);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** Book-unit WAC: product row, else pack variant rate ÷ pack_size (common after pack-only receives). */
export function resolveIngredientBookWac(
  purchasePriceSingle: number | null | undefined,
  variants?: IngredientPackingVariant[] | null
): number {
  const fromProduct = positiveCost(purchasePriceSingle);
  if (fromProduct > 0) return fromProduct;

  const packing = pickIngredientPackingVariant(variants);
  if (!packing) return 0;

  const packPrice = positiveCost(packing.purchase_price);
  const packSize = Number(packing.pack_size ?? 0);
  if (Boolean(packing.is_packing) && packSize > 0 && packPrice > 0) {
    return Math.round((packPrice / packSize) * 1_000_000) / 1_000_000;
  }
  if (packPrice > 0) return packPrice;
  return 0;
}

export type IngredientStockDisplayLines = {
  /** Packing / purchase unit when configured (e.g. cartons). */
  primary: string;
  /** Book qty in product base unit (kg, L, pcs). */
  secondary?: string;
  bookUnit: string;
};

export type IngredientStockDisplayOpts = {
  /** Warehouse godown/kitchen: one line in main pack unit, one line book total (no +remainder). */
  warehouse?: boolean;
};

export function pickIngredientPackingVariant(
  variants?: IngredientPackingVariant[] | null
): IngredientPackingVariant | undefined {
  if (!variants?.length) return undefined;
  return (
    variants.find((v) => v.is_packing && Number(v.pack_size) > 0) ?? variants[0]
  );
}

/** Warehouse / kitchen bins: packing on top, base unit total below. */
export function ingredientStockDisplayLines(
  bookQty: number,
  bookUnit: string | null | undefined,
  variants?: IngredientPackingVariant[] | null,
  opts?: IngredientStockDisplayOpts
): IngredientStockDisplayLines {
  const unit = normUnit(bookUnit || "unit");
  const book = Number(bookQty ?? 0);
  const secondary =
    Number.isFinite(book) && book !== 0
      ? `${fmtQty(book)} ${unit}`
      : `0 ${unit}`;

  const packing = pickIngredientPackingVariant(variants);
  if (!packing?.packing_name?.trim()) {
    return { primary: secondary, bookUnit: unit };
  }

  const name = packing.packing_name.trim();
  const packSize = Number(packing.pack_size ?? 0);
  const isCarton = Boolean(packing.is_packing) && packSize > 0;

  if (isCarton) {
    if (opts?.warehouse) {
      const sign = book < 0 ? -1 : 1;
      const inPacking =
        Math.round((Math.abs(book) / packSize) * 1000) / 1000 * sign;
      const primary = `${fmtQty(inPacking)} ${name}`;
      if (
        name.toLowerCase() === unit.toLowerCase() ||
        Math.abs(inPacking - book) < 0.001
      ) {
        return { primary, bookUnit: unit };
      }
      return { primary, secondary, bookUnit: unit };
    }
    const fullPacks = Math.floor(Math.abs(book) / packSize) * (book < 0 ? -1 : 1);
    const remainder =
      Math.round((book - fullPacks * packSize) * 1000) / 1000;
    let primary = `${fullPacks} ${name}`;
    if (Math.abs(remainder) > 0.001) {
      primary += ` + ${fmtQty(remainder)} ${unit}`;
    }
    return { primary, secondary, bookUnit: unit };
  }

  if (opts?.warehouse) {
    return { primary: secondary, bookUnit: unit };
  }

  return {
    primary: `${fmtQty(book)} ${name}`,
    secondary,
    bookUnit: unit,
  };
}

/** WAC is stored per book unit; show per book + per pack when pack_size is set. */
export function ingredientUnitCostDisplayLines(
  purchasePriceSingle: number | null | undefined,
  bookUnit: string | null | undefined,
  variants?: IngredientPackingVariant[] | null
): { primary: string; secondary?: string } {
  const unit = normUnit(bookUnit || "unit");
  const perBook = resolveIngredientBookWac(purchasePriceSingle, variants);
  const fmtPer = (amount: number, label: string) => {
    if (!Number.isFinite(amount)) return "—";
    const abs = Math.abs(amount);
    const digits =
      abs > 0 && abs < 0.01 ? 4 : abs > 0 && abs < 1 ? 3 : 2;
    return `Rs ${amount.toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: digits,
    })} / ${label}`;
  };

  const packing = pickIngredientPackingVariant(variants);
  const packSize = Number(packing?.pack_size ?? 0);
  const isPacking = Boolean(packing?.is_packing) && packSize > 0;
  const packName = packing?.packing_name?.trim();

  if (isPacking && packName) {
    return {
      primary: fmtPer(perBook * packSize, packName),
      secondary: fmtPer(perBook, unit),
    };
  }
  return { primary: fmtPer(perBook, unit) };
}

/** Inventory value = book qty × WAC per book unit. */
export function ingredientStockValue(
  bookQty: number,
  purchasePriceSingle: number | null | undefined
): number {
  const q = Number(bookQty ?? 0);
  const c = Number(purchasePriceSingle ?? 0);
  if (!Number.isFinite(q) || !Number.isFinite(c)) return 0;
  return Math.round(q * c * 100) / 100;
}

/** Single-line label for narrow tables / journey text. */
export function ingredientStockSingleLine(
  bookQty: number,
  bookUnit: string | null | undefined,
  variants?: IngredientPackingVariant[] | null,
  opts?: IngredientStockDisplayOpts
): string {
  const lines = ingredientStockDisplayLines(bookQty, bookUnit, variants, opts);
  if (!lines.secondary || lines.primary === lines.secondary) return lines.primary;
  return `${lines.primary} · ${lines.secondary}`;
}