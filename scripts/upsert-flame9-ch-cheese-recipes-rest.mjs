/**
 * Upsert Chicken (Ch) + Cheese (C) kitchen BOM per official Flame9 matrix (g → kg).
 * Uses Supabase REST + service role (.env.local). Does not modify .env.local.
 *
 * Usage:
 *   node scripts/upsert-flame9-ch-cheese-recipes-rest.mjs
 *   node scripts/upsert-flame9-ch-cheese-recipes-rest.mjs <shop-uuid>
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvLocal() {
  const envPath = path.join(root, ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!m || process.env[m[1]]) continue;
    let val = m[2].trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    process.env[m[1]] = val;
  }
}

loadEnvLocal();

const SHOP_ID =
  process.argv[2]?.trim() ||
  process.env.FLAME9_SHOP_ID ||
  "0e83faa2-26f9-4776-886c-f593f0f19dc7";

const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

if (!baseUrl || !serviceKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const G = (grams) => grams / 1000;

const PASTA_AMOUNTS = {
  Half: { ch: 70, c: 50 },
  Full: { ch: 100, c: 70 },
};
const SANDWICH_REGULAR = { Regular: { ch: 150, c: 100 } };
const WRAP_REGULAR = { Regular: { ch: 130, c: 50 } };
const CALZONE_REGULAR = { Regular: { ch: 180, c: 120 } };
const CHEESE_STICK_REGULAR = { Regular: { c: 200 } };
const ROLL_4PCS = { "4-Pcs": { ch: 220, c: 80 } };

const PIZZA_TRENDING = {
  'Small (7")': { ch: 80, c: 70 },
  'Medium (10")': { ch: 170, c: 150 },
  'Large (13")': { ch: 200, c: 190 },
  'X-Large (16")': { ch: 320, c: 300 },
};
const PIZZA_SIGNATURE = {
  'Small (7")': { ch: 80, c: 70 },
  'Medium (10")': { ch: 170, c: 150 },
  'Large (13")': { ch: 200, c: 200 },
  'X-Large (16")': { ch: 340, c: 300 },
};
const PIZZA_PREMIUM = {
  'Medium (10")': { ch: 200, c: 160 },
  'Large (13")': { ch: 280, c: 210 },
  'X-Large (16")': { ch: 360, c: 310 },
};
const PIZZA_ULTIMATE = {
  'Medium (10")': { ch: 220, c: 170 },
  'Large (13")': { ch: 300, c: 210 },
  'X-Large (16")': { ch: 400, c: 320 },
};

/** Category names on Flame 6 menu (case-insensitive match). */
const CAT_MATCH = [
  { key: "pasta", includes: ["pasta"] },
  { key: "sandwiches", includes: ["sandwich"] },
  { key: "wraps", includes: ["wrap", "calzone"] },
  { key: "rolls", includes: ["roll"] },
  { key: "trending", includes: ["trending"] },
  { key: "signature", includes: ["signature"] },
  { key: "premium", includes: ["premium crust"] },
  { key: "ultimate", includes: ["ultimate crust"] },
];

async function rest(path, opts = {}) {
  const url = `${baseUrl}/rest/v1/${path}`;
  const res = await fetch(url, {
    ...opts,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error(`${res.status} ${path}: ${String(data).slice(0, 400)}`);
  }
  return data;
}

async function fetchAll(table, query) {
  const rows = [];
  const pageSize = 500;
  let offset = 0;
  for (;;) {
    const q = `${query}&limit=${pageSize}&offset=${offset}`;
    const batch = await rest(`${table}?${q}`);
    if (!Array.isArray(batch) || batch.length === 0) break;
    rows.push(...batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }
  return rows;
}

function norm(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function matchCategoryKey(catName) {
  const n = norm(catName);
  for (const row of CAT_MATCH) {
    if (row.includes.some((frag) => n.includes(frag))) return row.key;
  }
  return null;
}

function buildSizeIndex(sizes) {
  const byProduct = new Map();
  for (const row of sizes) {
    const pid = String(row.product_id);
    if (!byProduct.has(pid)) byProduct.set(pid, new Map());
    byProduct.get(pid).set(String(row.size_name), String(row.id));
  }
  return byProduct;
}

function recipesForProductSizes(productId, sizeIndex, perSize, chickenId, cheeseId) {
  const out = [];
  const productSizes = sizeIndex.get(productId);
  if (!productSizes) return out;

  for (const [sizeName, amounts] of Object.entries(perSize)) {
    const menuSizeId = productSizes.get(sizeName);
    if (!menuSizeId) {
      console.warn(`  skip size "${sizeName}" — not on product ${productId}`);
      continue;
    }
    if (amounts.ch > 0) {
      out.push({
        parent_product_id: productId,
        ingredient_product_id: chickenId,
        quantity: G(amounts.ch),
        menu_size_id: menuSizeId,
      });
    }
    if (amounts.c > 0) {
      out.push({
        parent_product_id: productId,
        ingredient_product_id: cheeseId,
        quantity: G(amounts.c),
        menu_size_id: menuSizeId,
      });
    }
  }
  return out;
}

function matrixForCategoryKey(key) {
  switch (key) {
    case "pasta":
      return PASTA_AMOUNTS;
    case "sandwiches":
      return SANDWICH_REGULAR;
    case "trending":
      return PIZZA_TRENDING;
    case "signature":
      return PIZZA_SIGNATURE;
    case "premium":
      return PIZZA_PREMIUM;
    case "ultimate":
      return PIZZA_ULTIMATE;
    default:
      return null;
  }
}

function perProductMatrix(product, categoryKey) {
  const name = String(product.name || "");
  if (categoryKey === "wraps") {
    if (norm(name) === "calzone") return CALZONE_REGULAR;
    if (norm(name).includes("cheesy stick") || norm(name).includes("cheese stick"))
      return CHEESE_STICK_REGULAR;
    if (norm(name).includes("wrap")) return WRAP_REGULAR;
    return null;
  }
  if (categoryKey === "rolls") return ROLL_4PCS;
  return matrixForCategoryKey(categoryKey);
}

async function ensureRawIngredients(existing, categories) {
  const chickenId = existing.find((i) => norm(i.name) === "chicken")?.id;
  const cheeseId =
    existing.find((i) => norm(i.name) === "cheese")?.id ||
    existing.find((i) => norm(i.name) === "cheese stock")?.id;

  if (chickenId && cheeseId) {
    return { chickenId, cheeseId };
  }

  const rawCat =
    categories.find((c) => norm(c.name).includes("raw"))?.id ||
    categories.find((c) => norm(c.name).includes("ingredient"))?.id ||
    categories[0]?.id;

  if (!rawCat) {
    throw new Error("No category to attach raw Chicken/Cheese ingredients");
  }

  const toCreate = [];
  if (!chickenId) {
    toCreate.push({
      shop_id: SHOP_ID,
      name: "Chicken",
      unit: "kg",
      purchase_price_single: 700,
      sale_price_single: 0,
      current_stock: 0,
      min_stock_level: 5,
      category_id: rawCat,
      is_ingredient: true,
      show_in_restaurant_pos: false,
      note: "RAW_INGREDIENT|SECONDARY",
    });
  }
  if (!cheeseId) {
    toCreate.push({
      shop_id: SHOP_ID,
      name: "Cheese",
      unit: "kg",
      purchase_price_single: 1200,
      sale_price_single: 0,
      current_stock: 0,
      min_stock_level: 3,
      category_id: rawCat,
      is_ingredient: true,
      show_in_restaurant_pos: false,
      note: "RAW_INGREDIENT|SECONDARY",
    });
  }

  if (toCreate.length > 0) {
    const created = await rest("products", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(toCreate),
    });
    console.log(
      "Created ingredients:",
      created.map((r) => `${r.name} (${r.id})`).join(", ")
    );
    for (const r of created) {
      if (norm(r.name) === "chicken") existing.push(r);
      if (norm(r.name) === "cheese") existing.push(r);
    }
  }

  const chicken = existing.find((i) => norm(i.name) === "chicken")?.id;
  const cheese = existing.find((i) => norm(i.name) === "cheese")?.id;
  if (!chicken || !cheese) throw new Error("Could not resolve Chicken/Cheese IDs");
  return { chickenId: chicken, cheeseId: cheese };
}

async function main() {
  console.log("Shop:", SHOP_ID);
  console.log("REST:", baseUrl);

  const categories = await fetchAll(
    "categories",
    `select=id,name&shop_id=eq.${SHOP_ID}`
  );
  const catById = new Map(categories.map((c) => [c.id, c]));
  const catKeyById = new Map();
  for (const c of categories) {
    const key = matchCategoryKey(c.name);
    if (key) catKeyById.set(c.id, key);
  }

  const products = await fetchAll(
    "products",
    `select=id,name,category_id,is_ingredient&shop_id=eq.${SHOP_ID}&is_ingredient=eq.false`
  );

  let ingredients = await fetchAll(
    "products",
    `select=id,name&shop_id=eq.${SHOP_ID}&is_ingredient=eq.true`
  );

  const { chickenId, cheeseId } = await ensureRawIngredients(
    ingredients,
    categories
  );
  console.log("Chicken ingredient:", chickenId);
  console.log("Cheese ingredient:", cheeseId);

  const productIds = products.map((p) => p.id);
  if (productIds.length === 0) {
    console.error("No menu products in shop");
    process.exit(1);
  }

  const sizes = await fetchAll(
    "restaurant_menu_sizes",
    `select=id,product_id,size_name&shop_id=eq.${SHOP_ID}&product_id=in.(${productIds.join(",")})`
  );
  const sizeIndex = buildSizeIndex(sizes);

  const toInsert = [];
  let productsTouched = 0;

  for (const p of products) {
    const catKey = catKeyById.get(p.category_id);
    if (!catKey) continue;
    const matrix = perProductMatrix(p, catKey);
    if (!matrix) continue;
    const rows = recipesForProductSizes(
      p.id,
      sizeIndex,
      matrix,
      chickenId,
      cheeseId
    );
    if (rows.length === 0) {
      console.warn(`No recipe rows for ${p.name} (${catById.get(p.category_id)?.name})`);
      continue;
    }
    productsTouched++;
    toInsert.push(...rows);
    console.log(`  ${p.name}: ${rows.length} lines`);
  }

  console.log(`\nBuilt ${toInsert.length} recipe rows for ${productsTouched} products`);

  const menuIds = [...new Set(toInsert.map((r) => r.parent_product_id))];
  const existing = await fetchAll(
    "product_recipes",
    `select=id,parent_product_id,ingredient_product_id,menu_size_id&parent_product_id=in.(${menuIds.join(
      ","
    )})&ingredient_product_id=in.(${chickenId},${cheeseId})`
  );

  if (existing.length > 0) {
    const delIds = existing.map((r) => r.id);
    for (let i = 0; i < delIds.length; i += 80) {
      const chunk = delIds.slice(i, i + 80);
      await rest(`product_recipes?id=in.(${chunk.join(",")})`, {
        method: "DELETE",
        headers: { Prefer: "return=minimal" },
      });
    }
    console.log(`Deleted ${existing.length} old Ch/Cheese recipe rows`);
  }

  const batch = 100;
  let inserted = 0;
  for (let i = 0; i < toInsert.length; i += batch) {
    const chunk = toInsert.slice(i, i + batch);
    await rest("product_recipes", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(chunk),
    });
    inserted += chunk.length;
  }

  console.log(`Inserted ${inserted} recipe rows. Done.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});