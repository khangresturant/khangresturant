import { FLAME9_LOCAL_SHOP_ID } from "./seed-data";

const SHOP = FLAME9_LOCAL_SHOP_ID;
const CAT = "cat-raw-materials";

/** Stock items — primary / base BOM (not sold on POS). */
export const FLAME9_ING_DOUGH = "ff-ing-dough";
export const FLAME9_ING_PASTA_RAW = "ff-ing-pasta-raw";
export const FLAME9_ING_BURGER_BUN = "ff-ing-burger-bun";
export const FLAME9_ING_WRAP_BREAD = "ff-ing-wrap-bread";
export const FLAME9_ING_GHEE = "xpmo74ts6";

export function getFlame9PrimaryIngredientProducts(
  existingIds: Set<string>
): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];
  const defs = [
    {
      id: FLAME9_ING_DOUGH,
      name: "Pizza / Bakery Dough",
      unit: "kg",
      purchase_price_single: 180,
      current_stock: 40,
    },
    {
      id: FLAME9_ING_PASTA_RAW,
      name: "Pasta (Dry)",
      unit: "kg",
      purchase_price_single: 420,
      current_stock: 25,
    },
    {
      id: FLAME9_ING_BURGER_BUN,
      name: "Burger Bun",
      unit: "pcs",
      purchase_price_single: 35,
      current_stock: 200,
    },
    {
      id: FLAME9_ING_WRAP_BREAD,
      name: "Wrap / Roti Bread",
      unit: "pcs",
      purchase_price_single: 28,
      current_stock: 180,
    },
  ];

  for (const d of defs) {
    if (existingIds.has(d.id)) continue;
    rows.push({
      id: d.id,
      shop_id: SHOP,
      name: d.name,
      unit: d.unit,
      purchase_price_single: d.purchase_price_single,
      sale_price_single: 0,
      current_stock: d.current_stock,
      min_stock_level: 5,
      category_id: CAT,
      is_ingredient: true,
      note: "RAW_INGREDIENT|PRIMARY",
    });
  }

  return rows;
}

export function patchSecondaryIngredientNotes(
  products: Record<string, unknown>[]
): Record<string, unknown>[] {
  const secondaryIds = new Set(["inuags43u", "ff-ing-cheese"]);
  return products.map((p) => {
    const id = String(p.id);
    if (!secondaryIds.has(id)) return p;
    const note = String(p.note ?? "RAW_INGREDIENT");
    if (note.includes("SECONDARY")) return p;
    return { ...p, note: `${note}|SECONDARY` };
  });
}

export function getFlame9RawMaterialsCategory(): Record<string, unknown> {
  return { id: CAT, shop_id: SHOP, name: "Raw Materials" };
}