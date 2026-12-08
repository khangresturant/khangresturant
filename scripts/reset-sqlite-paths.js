const Database = require("better-sqlite3");
const { FLAME9_SQLITE_TABLES, getFlame9SeedData } = require("../src/lib/local-sqlite/seed-data.ts");

async function main() {
  const paths = process.argv.slice(2);
  const now = new Date().toISOString();
  for (const file of paths) {
    const db = new Database(file);
    const tx = db.transaction(() => {
      db.prepare("DELETE FROM app_rows").run();
      const ins = db.prepare(
        "INSERT INTO app_rows (table_name, row_id, data, updated_at) VALUES (?, ?, ?, ?)"
      );
      for (const table of FLAME9_SQLITE_TABLES) {
        for (const item of getFlame9SeedData(table)) {
          const row = item;
          const id = String(row.id);
          ins.run(table, id, JSON.stringify({ ...row, id }), now);
        }
      }
    });
    tx();
    db.close();
    console.log("RESET", file);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});