const FLAME9_LOCAL_SHOP_ID = "flame9-shop-local";
const FLAME9_STATION_IDS = {
  grill: "st-grill",
  fry: "st-fry",
  oven: "st-oven",
} as const;

/** Ch = chicken (g), C = cheese (g) — stored as kg in product_recipes. */
const G = (grams: number) => grams / 1000;

export const FLAME9_ING_CHICKEN = "inuags43u";
export const FLAME9_ING_CHEESE = "ff-ing-cheese";

type SizeDef = {
  id: string;
  shop_id: string;
  product_id: string;
  size_name: string;
  price: number;
  sort_order: number;
  is_available: boolean;
};

function menuProduct(opts: {
  id: string;
  name: string;
  category_id: string;
  station: string;
  sale_price_single?: number;
}) {
  const shopId = FLAME9_LOCAL_SHOP_ID;
  return {
    id: opts.id,
    shop_id: shopId,
    name: opts.name,
    unit: null,
    purchase_price_single: 0,
    sale_price_single: opts.sale_price_single ?? 0,
    current_stock: 0,
    min_stock_level: 0,
    category_id: opts.category_id,
    is_ingredient: false,
    not_discounted: false,
    show_in_restaurant_pos: true,
    kitchen_station_id: opts.station,
  };
}

function sizesFor(
  productId: string,
  defs: { size_name: string; price: number; sort?: number }[]
): SizeDef[] {
  const shopId = FLAME9_LOCAL_SHOP_ID;
  return defs.map((d, i) => ({
    id: `${productId}__${d.size_name.toLowerCase().replace(/\s+/g, "-")}`,
    shop_id: shopId,
    product_id: productId,
    size_name: d.size_name,
    price: d.price,
    sort_order: d.sort ?? i,
    is_available: true,
  }));
}

function recipeRow(
  id: string,
  parentId: string,
  ingId: string,
  grams: number,
  menuSizeId: string | null
) {
  return {
    id,
    parent_product_id: parentId,
    ingredient_product_id: ingId,
    quantity: G(grams),
    menu_size_id: menuSizeId,
  };
}

export function getFlame9RecipeMatrixCategories() {
  const shopId = FLAME9_LOCAL_SHOP_ID;
  return [
    { id: "cat-ff-fastfood", shop_id: shopId, name: "Fast Food" },
    { id: "cat-pz-trending", shop_id: shopId, name: "It's Trending" },
    { id: "cat-pz-signature", shop_id: shopId, name: "Signature Flavors" },
    { id: "cat-pz-premium", shop_id: shopId, name: "Premium Crust" },
    { id: "cat-pz-ultimate", shop_id: shopId, name: "Ultimate Crust" },
  ];
}

export function getFlame9RecipeMatrixProducts() {
  const shopId = FLAME9_LOCAL_SHOP_ID;
  return [
    {
      id: FLAME9_ING_CHEESE,
      shop_id: shopId,
      name: "Cheese",
      unit: "kg",
      purchase_price_single: 1200,
      sale_price_single: 0,
      current_stock: 15,
      min_stock_level: 3,
      category_id: "cat-ff-fastfood",
      is_ingredient: true,
      note: "RAW_INGREDIENT",
    },
    menuProduct({
      id: "ff-pasta",
      name: "Pasta",
      category_id: "cat-ff-fastfood",
      station: FLAME9_STATION_IDS.grill,
      sale_price_single: 450,
    }),
    menuProduct({
      id: "ff-sandwich",
      name: "Sandwich",
      category_id: "cat-ff-fastfood",
      station: FLAME9_STATION_IDS.grill,
      sale_price_single: 350,
    }),
    menuProduct({
      id: "ff-wraps",
      name: "Wraps",
      category_id: "cat-ff-fastfood",
      station: FLAME9_STATION_IDS.grill,
      sale_price_single: 380,
    }),
    menuProduct({
      id: "ff-calzone",
      name: "Calzone",
      category_id: "cat-ff-fastfood",
      station: FLAME9_STATION_IDS.oven,
      sale_price_single: 650,
    }),
    menuProduct({
      id: "ff-cheese-stick",
      name: "Cheese Stick",
      category_id: "cat-ff-fastfood",
      station: FLAME9_STATION_IDS.fry,
      sale_price_single: 250,
    }),
    menuProduct({
      id: "ff-roll",
      name: "Roll",
      category_id: "cat-ff-fastfood",
      station: FLAME9_STATION_IDS.grill,
      sale_price_single: 320,
    }),
    menuProduct({
      id: "ff-pz-trending",
      name: "Pizza — It's Trending",
      category_id: "cat-pz-trending",
      station: FLAME9_STATION_IDS.oven,
      sale_price_single: 800,
    }),
    menuProduct({
      id: "ff-pz-signature",
      name: "Pizza — Signature Flavors",
      category_id: "cat-pz-signature",
      station: FLAME9_STATION_IDS.oven,
      sale_price_single: 900,
    }),
    menuProduct({
      id: "ff-pz-premium",
      name: "Pizza — Premium Crust",
      category_id: "cat-pz-premium",
      station: FLAME9_STATION_IDS.oven,
      sale_price_single: 1100,
    }),
    menuProduct({
      id: "ff-pz-ultimate",
      name: "Pizza — Ultimate Crust",
      category_id: "cat-pz-ultimate",
      station: FLAME9_STATION_IDS.oven,
      sale_price_single: 1300,
    }),
  ];
}

export function getFlame9RecipeMatrixMenuSizes(): SizeDef[] {
  const shopId = FLAME9_LOCAL_SHOP_ID;
  const mk = (
    productId: string,
    defs: { size_name: string; price: number; sort?: number }[]
  ) => sizesFor(productId, defs).map((s) => ({ ...s, shop_id: shopId }));

  return [
    ...mk("ff-pasta", [
      { size_name: "Half", price: 400, sort: 0 },
      { size_name: "Full", price: 550, sort: 1 },
    ]),
    ...mk("ff-sandwich", [{ size_name: "Std", price: 350, sort: 0 }]),
    ...mk("ff-wraps", [{ size_name: "Std", price: 380, sort: 0 }]),
    ...mk("ff-calzone", [{ size_name: "Std", price: 650, sort: 0 }]),
    ...mk("ff-cheese-stick", [{ size_name: "Std", price: 250, sort: 0 }]),
    ...mk("ff-roll", [{ size_name: "Std", price: 320, sort: 0 }]),
    ...mk("ff-pz-trending", [
      { size_name: "Small", price: 700, sort: 0 },
      { size_name: "Medium", price: 900, sort: 1 },
      { size_name: "Large", price: 1100, sort: 2 },
      { size_name: "XL", price: 1400, sort: 3 },
    ]),
    ...mk("ff-pz-signature", [
      { size_name: "Small", price: 750, sort: 0 },
      { size_name: "Medium", price: 950, sort: 1 },
      { size_name: "Large", price: 1200, sort: 2 },
      { size_name: "XL", price: 1500, sort: 3 },
    ]),
    ...mk("ff-pz-premium", [
      { size_name: "Medium", price: 1100, sort: 0 },
      { size_name: "Large", price: 1400, sort: 1 },
      { size_name: "XL", price: 1700, sort: 2 },
    ]),
    ...mk("ff-pz-ultimate", [
      { size_name: "Medium", price: 1300, sort: 0 },
      { size_name: "Large", price: 1600, sort: 1 },
      { size_name: "XL", price: 1900, sort: 2 },
    ]),
  ];
}

type ChCheese = { ch?: number; c?: number };

function recipesForProduct(
  productId: string,
  sizeRows: { sizeId: string; amounts: ChCheese }[]
) {
  const rows: ReturnType<typeof recipeRow>[] = [];
  for (const row of sizeRows) {
    if (row.amounts.ch != null && row.amounts.ch > 0) {
      rows.push(
        recipeRow(
          `rc-${productId}-${row.sizeId}-ch`,
          productId,
          FLAME9_ING_CHICKEN,
          row.amounts.ch,
          row.sizeId
        )
      );
    }
    if (row.amounts.c != null && row.amounts.c > 0) {
      rows.push(
        recipeRow(
          `rc-${productId}-${row.sizeId}-c`,
          productId,
          FLAME9_ING_CHEESE,
          row.amounts.c,
          row.sizeId
        )
      );
    }
  }
  return rows;
}

function sizeId(productId: string, sizeName: string) {
  return `${productId}__${sizeName.toLowerCase().replace(/\s+/g, "-")}`;
}

export function getFlame9RecipeMatrixRecipes() {
  const sizes = getFlame9RecipeMatrixMenuSizes();
  const byProduct = new Map<string, Map<string, string>>();
  for (const s of sizes) {
    if (!byProduct.has(s.product_id)) byProduct.set(s.product_id, new Map());
    byProduct.get(s.product_id)!.set(s.size_name, s.id);
  }

  const pick = (pid: string, name: string) => byProduct.get(pid)!.get(name)!;

  const fastFood: ReturnType<typeof recipeRow>[] = [
    ...recipesForProduct("ff-pasta", [
      { sizeId: pick("ff-pasta", "Half"), amounts: { ch: 70, c: 50 } },
      { sizeId: pick("ff-pasta", "Full"), amounts: { ch: 100, c: 70 } },
    ]),
    ...recipesForProduct("ff-sandwich", [
      { sizeId: pick("ff-sandwich", "Std"), amounts: { ch: 150, c: 100 } },
    ]),
    ...recipesForProduct("ff-wraps", [
      { sizeId: pick("ff-wraps", "Std"), amounts: { ch: 130, c: 50 } },
    ]),
    ...recipesForProduct("ff-calzone", [
      { sizeId: pick("ff-calzone", "Std"), amounts: { ch: 180, c: 120 } },
    ]),
    ...recipesForProduct("ff-cheese-stick", [
      { sizeId: pick("ff-cheese-stick", "Std"), amounts: { c: 200 } },
    ]),
    ...recipesForProduct("ff-roll", [
      { sizeId: pick("ff-roll", "Std"), amounts: { ch: 220, c: 80 } },
    ]),
  ];

  const pzSizesSMXL = ["Small", "Medium", "Large", "XL"] as const;
  const trendingCh = [80, 170, 200, 320];
  const trendingC = [70, 150, 190, 300];
  const sigCh = [80, 170, 200, 340];
  const sigC = [70, 150, 200, 300];
  const premiumCh = [200, 280, 360];
  const premiumC = [160, 210, 310];
  const premiumSizes = ["Medium", "Large", "XL"] as const;
  const ultimateCh = [220, 300, 400];
  const ultimateC = [170, 210, 320];

  const trending = recipesForProduct(
    "ff-pz-trending",
    pzSizesSMXL.map((name, i) => ({
      sizeId: pick("ff-pz-trending", name),
      amounts: { ch: trendingCh[i], c: trendingC[i] },
    }))
  );
  const signature = recipesForProduct(
    "ff-pz-signature",
    pzSizesSMXL.map((name, i) => ({
      sizeId: pick("ff-pz-signature", name),
      amounts: { ch: sigCh[i], c: sigC[i] },
    }))
  );
  const premium = recipesForProduct(
    "ff-pz-premium",
    premiumSizes.map((name, i) => ({
      sizeId: pick("ff-pz-premium", name),
      amounts: { ch: premiumCh[i], c: premiumC[i] },
    }))
  );
  const ultimate = recipesForProduct(
    "ff-pz-ultimate",
    premiumSizes.map((name, i) => ({
      sizeId: pick("ff-pz-ultimate", name),
      amounts: { ch: ultimateCh[i], c: ultimateC[i] },
    }))
  );

  return [...fastFood, ...trending, ...signature, ...premium, ...ultimate];
}