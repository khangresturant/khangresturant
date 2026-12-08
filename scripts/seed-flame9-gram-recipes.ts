/**
 * Chicken + Cheese ingredients (book unit grams) and per-size recipes.
 * Purchase packs: Chicken 1 kg (1000 g), Cheese 2 kg (2000 g).
 * Usage: npx tsx scripts/seed-flame9-gram-recipes.ts [shop-uuid]
 */
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { buildFlame9FullMenuCatalog } from "../src/lib/local-sqlite/flame9-full-menu-catalog-seed";
import { buildFlame9FullMenuRecipes } from "../src/lib/local-sqlite/flame9-full-menu-recipes-seed";
import { FLAME9_ING_CHEESE, FLAME9_ING_CHICKEN } from "../src/lib/local-sqlite/flame9-recipe-matrix-seed";

const DEFAULT_SHOP = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const SHOP = process.argv[2]?.trim() || process.env.PUBLIC_MENU_SHOP_ID?.trim() || DEFAULT_SHOP;

function loadEnvLocal() {
  const p = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m || process.env[m[1]]) continue;
    process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
}

loadEnvLocal();

const conn =
  process.env.DIRECT_DATABASE_URL?.trim() ||
  process.env.DATABASE_URL?.trim() ||
  process.env.SUPABASE_DB_URL?.trim();

if (!conn) {
  console.error("Set DIRECT_DATABASE_URL");
  process.exit(1);
}

type LiveProduct = { id: string; name: string; category: string | null };

async function main() {
  const catalog = buildFlame9FullMenuCatalog();
  const recipes = buildFlame9FullMenuRecipes({
    products: catalog.products as { id: string; category_id?: string; name?: string; is_ingredient?: boolean }[],
    restaurant_menu_sizes: catalog.restaurant_menu_sizes as {
      product_id: string;
      size_name: string;
      id: string;
    }[],
  });

  const categoryName = new Map(
    catalog.categories.map((c) => [String(c.id), String(c.name)])
  );
  const productMeta = new Map(
    catalog.products.map((p) => [
      String(p.id),
      { name: String(p.name), category: categoryName.get(String(p.category_id)) || "" },
    ])
  );
  const sizeMeta = new Map(
    catalog.restaurant_menu_sizes.map((s) => [
      String(s.id),
      { productId: String(s.product_id), sizeName: String(s.size_name) },
    ])
  );

  const client = new pg.Client({ connectionString: conn, connectionTimeoutMillis: 20000 });
  await client.connect();
  console.log("Connected. Shop:", SHOP);

  await client.query(
    `ALTER TABLE products ADD COLUMN IF NOT EXISTS show_in_restaurant_pos BOOLEAN DEFAULT true`
  );
  await client.query(
    `ALTER TABLE product_recipes ADD COLUMN IF NOT EXISTS menu_size_id UUID`
  );

  const live = await client.query<LiveProduct>(
    `SELECT p.id, p.name, c.name AS category
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.shop_id = $1`,
    [SHOP]
  );
  const byCatName = new Map<string, string>();
  for (const row of live.rows) {
    byCatName.set(`${row.category || ""}||${row.name}`, row.id);
  }

  const sizeRows = await client.query<{ id: string; product_id: string; size_name: string }>(
    `SELECT id, product_id, size_name FROM restaurant_menu_sizes WHERE shop_id = $1`,
    [SHOP]
  );
  const sizeByProduct = new Map<string, string>();
  for (const row of sizeRows.rows) {
    sizeByProduct.set(`${row.product_id}||${row.size_name}`, row.id);
  }

  let rawCat = (
    await client.query<{ id: string }>(
      `SELECT id FROM categories WHERE shop_id = $1 AND name = 'Raw Materials' LIMIT 1`,
      [SHOP]
    )
  ).rows[0]?.id;
  if (!rawCat) {
    const ins = await client.query<{ id: string }>(
      `INSERT INTO categories (id, shop_id, name) VALUES (gen_random_uuid(), $1, 'Raw Materials') RETURNING id`,
      [SHOP]
    );
    rawCat = ins.rows[0].id;
  }

  async function ensureIngredient(name: string): Promise<string> {
    const found = await client.query<{ id: string }>(
      `SELECT id FROM products
       WHERE shop_id = $1 AND lower(name) = lower($2) AND COALESCE(is_ingredient, false) = true
       LIMIT 1`,
      [SHOP, name]
    );
    if (found.rows[0]) {
      await client.query(
        `UPDATE products
         SET unit = 'g',
             is_ingredient = true,
             show_in_restaurant_pos = false,
             sale_price_single = 0,
             category_id = $2,
             note = 'RAW_INGREDIENT'
         WHERE id = $1`,
        [found.rows[0].id, rawCat]
      );
      return found.rows[0].id;
    }
    const ins = await client.query<{ id: string }>(
      `INSERT INTO products (
         id, shop_id, name, category_id, unit, sale_price_single, purchase_price_single,
         current_stock, min_stock_level, is_ingredient, show_in_restaurant_pos, note
       ) VALUES (gen_random_uuid(), $1, $2, $3, 'g', 0, 0, 0, 0, true, false, 'RAW_INGREDIENT')
       RETURNING id`,
      [SHOP, name, rawCat]
    );
    return ins.rows[0].id;
  }

  const chickenId = await ensureIngredient("Chicken");
  const cheeseId = await ensureIngredient("Cheese");

  async function setPack(productId: string, packingName: string, packSize: number) {
    await client.query(`DELETE FROM product_variants WHERE product_id = $1`, [productId]);
    await client.query(
      `INSERT INTO product_variants (
         id, product_id, shop_id, packing_name, purchase_price, sale_price,
         stock_quantity, is_packing, pack_size
       ) VALUES (gen_random_uuid(), $1, $2, $3, 0, 0, 0, true, $4)`,
      [productId, SHOP, packingName, packSize]
    );
  }

  await setPack(chickenId, "1 kg", 1000);
  await setPack(cheeseId, "2 kg", 2000);

  const ingredientId = (catalogId: string) => {
    if (catalogId === FLAME9_ING_CHICKEN) return chickenId;
    if (catalogId === FLAME9_ING_CHEESE) return cheeseId;
    throw new Error(`Unknown ingredient ${catalogId}`);
  };

  const parentIds = new Set<string>();
  const rows: {
    parent: string;
    ingredient: string;
    quantity: number;
    sizeId: string;
  }[] = [];
  const missed: string[] = [];

  for (const recipe of recipes) {
    const meta = productMeta.get(String(recipe.parent_product_id));
    const size = sizeMeta.get(String(recipe.menu_size_id));
    if (!meta || !size) {
      missed.push(`meta ${recipe.id}`);
      continue;
    }
    const parent = byCatName.get(`${meta.category}||${meta.name}`);
    if (!parent) {
      missed.push(`${meta.category} / ${meta.name}`);
      continue;
    }
    const sizeId = sizeByProduct.get(`${parent}||${size.sizeName}`);
    if (!sizeId) {
      missed.push(`${meta.name} size ${size.sizeName}`);
      continue;
    }
    parentIds.add(parent);
    rows.push({
      parent,
      ingredient: ingredientId(String(recipe.ingredient_product_id)),
      quantity: Number(recipe.quantity),
      sizeId,
    });
  }

  await client.query("BEGIN");
  try {
    if (parentIds.size) {
      await client.query(`DELETE FROM product_recipes WHERE parent_product_id = ANY($1::uuid[])`, [
        [...parentIds],
      ]);
    }
    for (const row of rows) {
      await client.query(
        `INSERT INTO product_recipes (id, parent_product_id, ingredient_product_id, quantity, menu_size_id)
         VALUES (gen_random_uuid(), $1, $2, $3, $4)`,
        [row.parent, row.ingredient, row.quantity, row.sizeId]
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  }

  const check = await client.query(
    `SELECT p.name AS dish, c.name AS category, s.size_name, i.name AS ingredient, r.quantity, i.unit
     FROM product_recipes r
     JOIN products p ON p.id = r.parent_product_id
     JOIN categories c ON c.id = p.category_id
     JOIN products i ON i.id = r.ingredient_product_id
     LEFT JOIN restaurant_menu_sizes s ON s.id = r.menu_size_id
     WHERE p.shop_id = $1
       AND p.name IN ('Hot & Spicy', 'Flame9 Signature', 'Flame9 Crust', 'Kabab Stuff Crust', 'Flame9 Pasta', 'Flame9 Sandwich', 'Flame9 Wrap', 'Calzone', 'Cheesy Sticks', 'Stuffed Chicken Roll')
     ORDER BY c.name, p.name, s.sort_order, i.name`,
    [SHOP]
  );
  console.log("sample");
  for (const row of check.rows) {
    console.log(
      `${row.category} | ${row.dish} | ${row.size_name} | ${row.ingredient} ${row.quantity}${row.unit}`
    );
  }
  const packs = await client.query(
    `SELECT p.name, p.unit, v.packing_name, v.pack_size, v.is_packing
     FROM products p
     JOIN product_variants v ON v.product_id = p.id
     WHERE p.id = ANY($1::uuid[])`,
    [[chickenId, cheeseId]]
  );
  console.log("packs", packs.rows);
  console.log("recipes", rows.length, "parents", parentIds.size, "missed", [...new Set(missed)].length);
  if (missed.length) console.log("missed_sample", [...new Set(missed)].slice(0, 12));
  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
