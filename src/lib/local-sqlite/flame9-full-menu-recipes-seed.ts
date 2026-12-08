import { FLAME9_ING_CHICKEN, FLAME9_ING_CHEESE } from "./flame9-recipe-matrix-seed";
import { FLAME9_MENU_CAT } from "./flame9-full-menu-catalog-seed";

/** Recipe quantity is stored in grams. Ingredient book unit is g. */

type SizeRow = {
  product_id: string;
  size_name: string;
  id: string;
};

type ProductRow = {
  id: string;
  category_id?: string;
  name?: string;
  is_ingredient?: boolean;
};

function recipeRow(opts: {
  id: string;
  parent_product_id: string;
  ingredient_product_id: string;
  grams: number;
  menu_size_id: string;
}) {
  return {
    id: opts.id,
    parent_product_id: opts.parent_product_id,
    ingredient_product_id: opts.ingredient_product_id,
    quantity: opts.grams,
    menu_size_id: opts.menu_size_id,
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

type ChCheese = { ch?: number; c?: number };

function recipesForProductSizes(
  productId: string,
  sizeIndex: Map<string, Map<string, string>>,
  perSize: Record<string, ChCheese>
) {
  const rows: ReturnType<typeof recipeRow>[] = [];
  const productSizes = sizeIndex.get(productId);
  if (!productSizes) return rows;

  for (const [sizeName, amounts] of Object.entries(perSize)) {
    const menuSizeId = productSizes.get(sizeName);
    if (!menuSizeId) continue;
    if (amounts.ch != null && amounts.ch > 0) {
      rows.push(
        recipeRow({
          id: `rc-${productId}-${menuSizeId}-ch`,
          parent_product_id: productId,
          ingredient_product_id: FLAME9_ING_CHICKEN,
          grams: amounts.ch,
          menu_size_id: menuSizeId,
        })
      );
    }
    if (amounts.c != null && amounts.c > 0) {
      rows.push(
        recipeRow({
          id: `rc-${productId}-${menuSizeId}-c`,
          parent_product_id: productId,
          ingredient_product_id: FLAME9_ING_CHEESE,
          grams: amounts.c,
          menu_size_id: menuSizeId,
        })
      );
    }
  }
  return rows;
}

function productsInCategory(products: ProductRow[], categoryId: string) {
  return products.filter(
    (p) => !p.is_ingredient && String(p.category_id) === categoryId
  );
}

const PASTA_AMOUNTS: Record<string, ChCheese> = {
  Half: { ch: 70, c: 50 },
  Full: { ch: 100, c: 70 },
};

const SANDWICH_REGULAR: Record<string, ChCheese> = {
  Regular: { ch: 150, c: 100 },
};

const WRAP_REGULAR: Record<string, ChCheese> = {
  Regular: { ch: 130, c: 50 },
};

const CALZONE_REGULAR: Record<string, ChCheese> = {
  Regular: { ch: 180, c: 120 },
};

const CHEESE_STICK_REGULAR: Record<string, ChCheese> = {
  Regular: { c: 200 },
};

const ROLL_4PCS: Record<string, ChCheese> = {
  "4-Pcs": { ch: 220, c: 80 },
};

const PIZZA_TRENDING: Record<string, ChCheese> = {
  'Small (7")': { ch: 80, c: 70 },
  'Medium (10")': { ch: 170, c: 150 },
  'Large (13")': { ch: 200, c: 190 },
  'X-Large (16")': { ch: 320, c: 300 },
};

const PIZZA_SIGNATURE: Record<string, ChCheese> = {
  'Small (7")': { ch: 80, c: 70 },
  'Medium (10")': { ch: 170, c: 150 },
  'Large (13")': { ch: 200, c: 200 },
  'X-Large (16")': { ch: 340, c: 300 },
};

const PIZZA_PREMIUM: Record<string, ChCheese> = {
  'Medium (10")': { ch: 200, c: 160 },
  'Large (13")': { ch: 280, c: 210 },
  'X-Large (16")': { ch: 360, c: 310 },
};

const PIZZA_ULTIMATE: Record<string, ChCheese> = {
  'Medium (10")': { ch: 220, c: 170 },
  'Large (13")': { ch: 300, c: 210 },
  'X-Large (16")': { ch: 400, c: 320 },
};

export function buildFlame9FullMenuRecipes(ctx: {
  products: ProductRow[];
  restaurant_menu_sizes: SizeRow[];
}): ReturnType<typeof recipeRow>[] {
  const sizeIndex = buildSizeIndex(ctx.restaurant_menu_sizes);
  const out: ReturnType<typeof recipeRow>[] = [];

  for (const p of productsInCategory(ctx.products, FLAME9_MENU_CAT.pasta)) {
    out.push(...recipesForProductSizes(String(p.id), sizeIndex, PASTA_AMOUNTS));
  }

  for (const p of productsInCategory(ctx.products, FLAME9_MENU_CAT.sandwiches)) {
    out.push(...recipesForProductSizes(String(p.id), sizeIndex, SANDWICH_REGULAR));
  }

  const wrapsCat = productsInCategory(ctx.products, FLAME9_MENU_CAT.wraps);
  for (const p of wrapsCat) {
    const name = String(p.name ?? "");
    if (name === "Calzone") {
      out.push(...recipesForProductSizes(String(p.id), sizeIndex, CALZONE_REGULAR));
    } else if (name === "Cheesy Sticks") {
      out.push(...recipesForProductSizes(String(p.id), sizeIndex, CHEESE_STICK_REGULAR));
    } else if (name.includes("Wrap")) {
      out.push(...recipesForProductSizes(String(p.id), sizeIndex, WRAP_REGULAR));
    }
  }

  for (const p of productsInCategory(ctx.products, FLAME9_MENU_CAT.rolls)) {
    out.push(...recipesForProductSizes(String(p.id), sizeIndex, ROLL_4PCS));
  }

  const pizzaMatrix: [string, Record<string, ChCheese>][] = [
    [FLAME9_MENU_CAT.trending, PIZZA_TRENDING],
    [FLAME9_MENU_CAT.signature, PIZZA_SIGNATURE],
    [FLAME9_MENU_CAT.premium, PIZZA_PREMIUM],
    [FLAME9_MENU_CAT.ultimate, PIZZA_ULTIMATE],
  ];

  for (const [catId, matrix] of pizzaMatrix) {
    for (const p of productsInCategory(ctx.products, catId)) {
      out.push(...recipesForProductSizes(String(p.id), sizeIndex, matrix));
    }
  }

  return out;
}