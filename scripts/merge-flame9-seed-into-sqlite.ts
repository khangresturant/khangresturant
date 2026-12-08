/**
 * Merge Flame 9 seed rows (by id) into local SQLite without wiping existing data.
 * Usage: npx tsx scripts/merge-flame9-seed-into-sqlite.ts [path-to.sqlite]
 */
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { getFlame9SeedData } from "../src/lib/local-sqlite/seed-data";

const dbPath =
  process.argv[2] ||
  path.join(process.cwd(), "data", "cafe-master.sqlite");

if (!fs.existsSync(dbPath)) {
  console.error("DB not found:", dbPath);
  process.exit(1);
}

const TABLES = [
  "categories",
  "products",
  "product_recipes",
  "restaurant_menu_sizes",
] as const;

const db = new Database(dbPath);

function readRows(table: string) {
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

for (const table of TABLES) {
  const seed = getFlame9SeedData(table) as Record<string, unknown>[];
  if (!Array.isArray(seed) || !seed.length) continue;
  const existing = readRows(table);
  const ids = new Set(existing.map((r) => String(r.id)));
  const toAdd = seed.filter((s) => s?.id && !ids.has(String(s.id)));
  if (!toAdd.length) {
    console.log(`${table}: up to date (${existing.length} rows)`);
    continue;
  }
  writeRows(table, [...existing, ...toAdd]);
  console.log(`${table}: +${toAdd.length} (total ${existing.length + toAdd.length})`);
}

const recipes = readRows("product_recipes").length;
const menu = readRows("products").filter((p) => !p.is_ingredient).length;
console.log("Done.", dbPath);
console.log("Menu items:", menu, "| recipe lines:", recipes);
db.close();