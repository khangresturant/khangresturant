/**
 * Merge new Flame 9 seed rows (by id) into local SQLite without wiping existing data.
 * Usage: node scripts/merge-flame9-seed-into-sqlite.mjs [path-to-cafe-master.sqlite]
 */
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

const dbPath =
  process.argv[2] ||
  path.join(__dirname, "..", "data", "cafe-master.sqlite");

if (!fs.existsSync(dbPath)) {
  console.error("DB not found:", dbPath);
  process.exit(1);
}

/** @type {typeof import("../src/lib/local-sqlite/seed-data.ts")} */
const seedData = require("../src/lib/local-sqlite/seed-data.ts");

const TABLES = [
  "categories",
  "products",
  "product_recipes",
  "restaurant_menu_sizes",
  "restaurant_deals",
  "restaurant_deal_items",
];

const db = new Database(dbPath);

function readRows(table) {
  return db
    .prepare("SELECT row_id, data FROM app_rows WHERE table_name = ?")
    .all(table)
    .map((r) => JSON.parse(r.data));
}

function writeRows(table, rows) {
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

let summary = [];
for (const table of TABLES) {
  const seed = seedData.getFlame9SeedData(table);
  if (!Array.isArray(seed) || !seed.length) continue;
  const existing = readRows(table);
  const ids = new Set(existing.map((r) => String(r.id)));
  const toAdd = seed.filter((s) => s?.id && !ids.has(String(s.id)));
  if (!toAdd.length) {
    summary.push(`${table}: already up to date (${existing.length} rows)`);
    continue;
  }
  writeRows(table, [...existing, ...toAdd]);
  summary.push(`${table}: +${toAdd.length} rows (now ${existing.length + toAdd.length})`);
}

console.log("Merged into", dbPath);
for (const line of summary) console.log(" ", line);

const names = readRows("products")
  .filter((p) => !p.is_ingredient)
  .map((p) => p.name);
console.log("Menu items:", names.join(" | "));

db.close();