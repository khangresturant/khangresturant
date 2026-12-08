const Database = require("better-sqlite3");
const path = process.argv[2];
const db = new Database(path, { readonly: true });
const names = db
  .prepare("SELECT data FROM app_rows WHERE table_name = 'products'")
  .all()
  .map((r) => JSON.parse(r.data).name);
console.log(path);
console.log(names.join(" | ") || "(no products)");
db.close();