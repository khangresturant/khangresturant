import { FLAME9_MENU_CAT } from "./flame9-full-menu-catalog-seed";
import {
  FLAME9_ING_BURGER_BUN,
  FLAME9_ING_DOUGH,
  FLAME9_ING_GHEE,
  FLAME9_ING_PASTA_RAW,
  FLAME9_ING_WRAP_BREAD,
} from "./flame9-primary-ingredients-seed";

const G = (grams: number) => grams / 1000;

type SizeRow = { product_id: string; size_name: string; id: string };
type ProductRow = { id: string; category_id?: string; name?: string; is_ingredient?: boolean };

function recipeRow(opts: {
  id: string;
  parent_product_id: string;
  ingredient_product_id: string;
  grams: number;
  menu_size_id: string;
  tier?: "primary" | "secondary";
}) {
  return {
    id: opts.id,
    parent_product_id: opts.parent_product_id,
    ingredient_product_id: opts.ingredient_product_id,
    quantity: G(opts.grams),
    menu_size_id: opts.menu_size_id,
    recipe_tier: opts.tier ?? "primary",
  };
}

function buildSizeIndex(sizes: SizeRow[]): Map<string, Map<string, string>> {
  const byProduct = new Map<string, Map<string, string>>();
  for (const row of sizes) {
    const pid = String(row.product_id);
    if (!byProduct.has(pid)) byProduct.set(pid, new Map());
    byProduct.get(pid)!.set(String(row.size_name), String(row.id));
  }
  return byProduct;
}

type ChCheese = { dough?: number; pasta?: number; ghee?: number; bun?: number; wrap?: number };

function recipesForProductSizes(
  productId: string,
  sizeIndex: Map<string, Map<string, string>>,
  perSize: Record<string, ChCheese>,
  tier: "primary" = "primary"
) {
  const rows: ReturnType<typeof recipeRow>[] = [];
  const productSizes = sizeIndex.get(productId);
  if (!productSizes) return rows;

  for (const [sizeName, amounts] of Object.entries(perSize)) {
    const menuSizeId = productSizes.get(sizeName);
    if (!menuSizeId) continue;

    const push = (
      suffix: string,
      ingId: string,
      amount?: number,
      mode: "kg" | "pcs" = "kg"
    ) => {
      if (amount == null || amount <= 0) return;
      rows.push({
        id: `rc-p-${productId}-${menuSizeId}-${suffix}`,
        parent_product_id: productId,
        ingredient_product_id: ingId,
        quantity: mode === "pcs" ? amount : G(amount),
        menu_size_id: menuSizeId,
        recipe_tier: tier,
      });
    };

    push("dough", FLAME9_ING_DOUGH, amounts.dough);
    push("pasta", FLAME9_ING_PASTA_RAW, amounts.pasta);
    push("ghee", FLAME9_ING_GHEE, amounts.ghee);
    push("bun", FLAME9_ING_BURGER_BUN, amounts.bun, "pcs");
    push("wrap", FLAME9_ING_WRAP_BREAD, amounts.wrap, "pcs");
  }
  return rows;
}

function productsInCategory(products: ProductRow[], categoryId: string) {
  return products.filter(
    (p) => !p.is_ingredient && String(p.category_id) === categoryId
  );
}

/** Primary base BOM — update when official Flame9 primary sheet is provided. */
const PASTA_PRIMARY: Record<string, ChCheese> = {
  Half: { pasta: 65, ghee: 12 },
  Full: { pasta: 110, ghee: 18 },
};

const SANDWICH_PRIMARY: Record<string, ChCheese> = {
  Regular: { bun: 1, ghee: 15 },
};

const WRAP_PRIMARY: Record<string, ChCheese> = {
  Regular: { wrap: 1, ghee: 10 },
};

const CALZONE_PRIMARY: Record<string, ChCheese> = {
  Regular: { dough: 200, ghee: 15 },
};

const CHEESE_STICK_PRIMARY: Record<string, ChCheese> = {
  Regular: { dough: 120, ghee: 8 },
};

const ROLL_PRIMARY: Record<string, ChCheese> = {
  "4-Pcs": { wrap: 4, ghee: 20 },
};

const BURGER_PRIMARY: Record<string, ChCheese> = {
  Regular: { bun: 1, ghee: 12 },
};

const PIZZA_DOUGH_TRENDING: Record<string, ChCheese> = {
  'Small (7")': { dough: 120 },
  'Medium (10")': { dough: 210 },
  'Large (13")': { dough: 280 },
  'X-Large (16")': { dough: 360 },
};

const PIZZA_DOUGH_SIG: Record<string, ChCheese> = {
  'Small (7")': { dough: 125 },
  'Medium (10")': { dough: 220 },
  'Large (13")': { dough: 295 },
  'X-Large (16")': { dough: 380 },
};

const PIZZA_DOUGH_PREM: Record<string, ChCheese> = {
  'Medium (10")': { dough: 240 },
  'Large (13")': { dough: 320 },
  'X-Large (16")': { dough: 410 },
};

const PIZZA_DOUGH_ULT: Record<string, ChCheese> = {
  'Medium (10")': { dough: 260 },
  'Large (13")': { dough: 350 },
  'X-Large (16")': { dough: 450 },
};

export function buildFlame9PrimaryMenuRecipes(ctx: {
  products: ProductRow[];
  restaurant_menu_sizes: SizeRow[];
}): ReturnType<typeof recipeRow>[] {
  const sizeIndex = buildSizeIndex(ctx.restaurant_menu_sizes);
  const out: ReturnType<typeof recipeRow>[] = [];

  for (const p of productsInCategory(ctx.products, FLAME9_MENU_CAT.pasta)) {
    out.push(...recipesForProductSizes(String(p.id), sizeIndex, PASTA_PRIMARY));
  }
  for (const p of productsInCategory(ctx.products, FLAME9_MENU_CAT.sandwiches)) {
    out.push(...recipesForProductSizes(String(p.id), sizeIndex, SANDWICH_PRIMARY));
  }
  for (const p of productsInCategory(ctx.products, FLAME9_MENU_CAT.burgers)) {
    const name = String(p.name ?? "");
    if (name === "Make Your Own Burger") continue;
    out.push(...recipesForProductSizes(String(p.id), sizeIndex, BURGER_PRIMARY));
  }
  for (const p of productsInCategory(ctx.products, FLAME9_MENU_CAT.wraps)) {
    const name = String(p.name ?? "");
    if (name === "Calzone") {
      out.push(...recipesForProductSizes(String(p.id), sizeIndex, CALZONE_PRIMARY));
    } else if (name === "Cheesy Sticks") {
      out.push(...recipesForProductSizes(String(p.id), sizeIndex, CHEESE_STICK_PRIMARY));
    } else if (name.includes("Wrap")) {
      out.push(...recipesForProductSizes(String(p.id), sizeIndex, WRAP_PRIMARY));
    }
  }
  for (const p of productsInCategory(ctx.products, FLAME9_MENU_CAT.rolls)) {
    out.push(...recipesForProductSizes(String(p.id), sizeIndex, ROLL_PRIMARY));
  }

  const pizzaDough: [string, Record<string, ChCheese>][] = [
    [FLAME9_MENU_CAT.trending, PIZZA_DOUGH_TRENDING],
    [FLAME9_MENU_CAT.signature, PIZZA_DOUGH_SIG],
    [FLAME9_MENU_CAT.premium, PIZZA_DOUGH_PREM],
    [FLAME9_MENU_CAT.ultimate, PIZZA_DOUGH_ULT],
  ];
  for (const [catId, matrix] of pizzaDough) {
    for (const p of productsInCategory(ctx.products, catId)) {
      out.push(...recipesForProductSizes(String(p.id), sizeIndex, matrix));
    }
  }

  return out;
}