/**
 * Load full Flame9 menu catalog into local SQLite (keeps ingredient products).
 * Usage: npx tsx scripts/seed-flame9-full-menu.ts [path-to.sqlite]
 */
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { buildFlame9FullMenuCatalog } from "../src/lib/local-sqlite/flame9-full-menu-catalog-seed";
import { buildFlame9FullMenuRecipes } from "../src/lib/local-sqlite/flame9-full-menu-recipes-seed";

const dbPath =
  process.argv[2] || path.join(process.cwd(), "data", "cafe-master.sqlite");

if (!fs.existsSync(dbPath)) {
  console.error("DB not found:", dbPath);
  process.exit(1);
}

const catalog = buildFlame9FullMenuCatalog();
const product_recipes = buildFlame9FullMenuRecipes({
  products: catalog.products as { id: string; category_id?: string; name?: string; is_ingredient?: boolean }[],
  restaurant_menu_sizes: catalog.restaurant_menu_sizes as {
    id: string;
    product_id: string;
    size_name: string;
  }[],
});
const db = new Database(dbPath);

function readRows(table: string): Record<string, unknown>[] {
  return db
    .prepare("SELECT data FROM app_rows WHERE table_name = ?")
    .all(table)
    .map((r: { data: string }) => JSON.parse(r.data) as Record<string, unknown>);
}

function writeRows(table: string, rows: Record<string, unknown>[]) {
  const now = new Date().toISOString();
  const del = db.prepare("DELETE FROM app_rows WHERE table_name = ?");
  const ins = db.prepare(
    "INSERT INTO app_rows (table_name, row_id, data, updated_at) VALUES (?, ?, ?, ?)"
  );
  const run = db.transaction(() => {
    del.run(table);
    for (const row of rows) {
      const id = String(row.id);
      ins.run(table, id, JSON.stringify(row), now);
    }
  });
  run();
}

function isIngredient(row: Record<string, unknown>): boolean {
  if (row.is_ingredient === true) return true;
  return String(row.note ?? "").includes("RAW_INGREDIENT");
}

const existingProducts = readRows("products");
const ingredients = existingProducts.filter(isIngredient);
const mergedProducts = [...ingredients, ...catalog.products];

const tables: { key: keyof typeof catalog; table: string }[] = [
  { key: "categories", table: "categories" },
  { key: "products", table: "products" },
  { key: "restaurant_menu_sizes", table: "restaurant_menu_sizes" },
  { key: "restaurant_deals", table: "restaurant_deals" },
  { key: "restaurant_deal_items", table: "restaurant_deal_items" },
  { key: "restaurant_modifiers", table: "restaurant_modifiers" },
];

writeRows("product_recipes", product_recipes);
console.log(`product_recipes: ${product_recipes.length} rows`);

for (const { key, table } of tables) {
  const rows =
    table === "products"
      ? mergedProducts
      : (catalog[key] as Record<string, unknown>[]);
  writeRows(table, rows);
  console.log(`${table}: ${rows.length} rows`);
}

console.log("Done.", dbPath);
console.log(
  "Menu items:",
  catalog.meta.menuProductCount,
  "| deal combos:",
  catalog.restaurant_deals.length,
  "| recipe lines:",
  product_recipes.length
);
db.close();