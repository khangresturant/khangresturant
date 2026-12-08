/**
 * One-off: align godown/kitchen bin rows to products.current_stock (book).
 * Usage: npx tsx scripts/reconcile-warehouse-bins.ts [sqlite-path]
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

const db = new Database(dbPath);
const EPS = 0.0005;

function readRows(table: string): Record<string, unknown>[] {
  return db
    .prepare("SELECT data FROM app_rows WHERE table_name = ?")
    .all(table)
    .map((r: { data: string }) => JSON.parse(r.data) as Record<string, unknown>);
}

function writeRows(table: string, rows: Record<string, unknown>[]) {
  const now = new Date().toISOString();
  db.transaction(() => {
    db.prepare("DELETE FROM app_rows WHERE table_name = ?").run(table);
    const ins = db.prepare(
      "INSERT INTO app_rows (table_name, row_id, data, updated_at) VALUES (?, ?, ?, ?)"
    );
    for (const row of rows) {
      const id = String(row.id);
      ins.run(table, id, JSON.stringify(row), now);
    }
  })();
}

const warehouses = readRows("warehouses");
const godown = warehouses.find((w) =>
  String(w.name).toLowerCase().includes("godown")
);
const kitchen = warehouses.find((w) =>
  String(w.name).toLowerCase().includes("kitchen")
);
if (!godown?.id || !kitchen?.id) {
  console.error("Missing godown/kitchen warehouses");
  process.exit(1);
}
const godownId = String(godown.id);
const kitchenId = String(kitchen.id);
const shopId = String(godown.shop_id ?? warehouses[0]?.shop_id ?? "");

let stock = readRows("stock");
const products = readRows("products").filter((p) => p.is_ingredient);

function binQty(productId: string, whId: string) {
  return Number(
    stock.find(
      (r) => r.product_id === productId && r.warehouse_id === whId
    )?.quantity_single ?? 0
  );
}

function upsertBin(productId: string, whId: string, qty: number) {
  const q = Math.max(0, qty);
  const existing = stock.find(
    (r) => r.product_id === productId && r.warehouse_id === whId
  );
  if (q <= 0) {
    if (existing) stock = stock.filter((r) => r.id !== existing.id);
    return;
  }
  if (existing) {
    stock = stock.map((r) =>
      r.id === existing.id ? { ...r, quantity_single: q } : r
    );
  } else {
    stock.push({
      id: `stk-${productId.slice(0, 6)}-${whId.slice(0, 6)}`,
      shop_id: shopId,
      product_id: productId,
      warehouse_id: whId,
      quantity_single: q,
      quantity_pack: 0,
    });
  }
}

let fixed = 0;
for (const p of products) {
  const pid = String(p.id);
  const book = Number(p.current_stock ?? 0);
  let g = binQty(pid, godownId);
  let k = binQty(pid, kitchenId);
  let allocated = g + k;

  if (allocated > book + EPS) {
    let excess = allocated - book;
    const tk = Math.min(excess, k);
    k -= tk;
    excess -= tk;
    const tg = Math.min(excess, g);
    g -= tg;
    upsertBin(pid, godownId, g);
    upsertBin(pid, kitchenId, k);
    console.log(
      `TRIM ${p.name}: book ${book} was bins ${allocated} → godown ${g}, kitchen ${k}`
    );
    fixed++;
  } else if (book > allocated + EPS) {
    const shortfall = book - allocated;
    g += shortfall;
    upsertBin(pid, godownId, g);
    console.log(
      `FILL ${p.name}: book ${book} was bins ${allocated} → godown ${g} (+${shortfall} unallocated→godown)`
    );
    fixed++;
  }
}

writeRows("stock", stock);
console.log("Done.", dbPath, "adjusted", fixed, "ingredient(s)");
db.close();