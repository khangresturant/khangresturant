/**
 * Remove demo / legacy POS menu from local SQLite. Keeps raw ingredients only.
 * Usage: npx tsx scripts/clear-flame9-demo-menu.ts [path-to.sqlite]
 */
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

const dbPath =
  process.argv[2] || path.join(process.cwd(), "data", "cafe-master.sqlite");

if (!fs.existsSync(dbPath)) {
  console.error("DB not found:", dbPath);
  process.exit(1);
}

const MENU_TABLES = [
  "restaurant_deal_items",
  "restaurant_deals",
  "restaurant_menu_sizes",
  "product_recipes",
  "restaurant_modifiers",
] as const;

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

function deleteTable(table: string) {
  db.prepare("DELETE FROM app_rows WHERE table_name = ?").run(table);
}

function isIngredient(row: Record<string, unknown>): boolean {
  if (row.is_ingredient === true) return true;
  const note = String(row.note ?? "");
  return note.includes("RAW_INGREDIENT");
}

const products = readRows("products");
const keptProducts = products.filter(isIngredient);
const removedProductIds = new Set(
  products.filter((p) => !isIngredient(p)).map((p) => String(p.id))
);

writeRows("products", keptProducts);
deleteTable("categories");

for (const table of MENU_TABLES) {
  if (table === "product_recipes") {
    const recipes = readRows("product_recipes");
    const kept = recipes.filter(
      (r) => !removedProductIds.has(String(r.parent_product_id))
    );
    writeRows("product_recipes", kept);
    continue;
  }
  deleteTable(table);
}

console.log("Cleared demo menu in", dbPath);
console.log(
  "Products:",
  products.length,
  "→",
  keptProducts.length,
  "(ingredients:",
  keptProducts.map((p) => p.name).join(", "),
  ")"
);
console.log(
  "Removed categories, menu sizes, deals, modifiers, and",
  removedProductIds.size,
  "menu product(s)."
);

db.close();