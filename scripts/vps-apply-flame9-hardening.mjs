import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const sqlFile = path.join(root, "supabase/migrations/20261204_flame9_cafe_panel_hardening.sql");
const sql = fs.readFileSync(sqlFile, "utf8");
const required = JSON.parse(
  fs.readFileSync(path.join(root, "scripts/flame9-cafe-panel-required.json"), "utf8")
);
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";

const auditSql = required.columns
  .map(
    ([t, c]) => `SELECT '${t}.${c}' AS missing WHERE NOT EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema='public' AND table_name='${t}' AND column_name='${c}'
)`
  )
  .join("\nUNION ALL\n");

const remote = `set -e
cd ${appDir}
mkdir -p supabase/migrations
docker exec -i flame9-db-1 psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<'EOSQL'
${sql}
EOSQL
echo "=== panel column audit (empty = OK) ==="
docker exec flame9-db-1 psql -U postgres -t -A -c "${auditSql.replace(/\n/g, " ")}"
echo "=== purchase GL smoke (rolls back) ==="
PROD=$(docker exec flame9-db-1 psql -U postgres -t -A -c "SELECT id FROM products WHERE shop_id='${shop}' AND COALESCE(is_ingredient,false)=true AND lower(name)='chicken' LIMIT 1")
docker exec -i flame9-db-1 psql -U postgres -v ON_ERROR_STOP=1 <<EOSMOKE
BEGIN;
SELECT public.atomic_receive_purchase(jsonb_build_object(
  'shop_id', '${shop}',
  'total_amount', 100,
  'paid_amount', 100,
  'discount', 0,
  'tax_amount', 0,
  'status', 'PAID',
  'payment_mode', 'cash',
  'items', jsonb_build_array(jsonb_build_object('product_id', '$PROD', 'quantity', 1, 'purchase_price', 100))
));
ROLLBACK;
EOSMOKE
echo "=== hx_assert_journal_balanced uses entry_id ==="
docker exec flame9-db-1 psql -U postgres -t -A -c "SELECT pg_get_functiondef(oid) LIKE '%entry_id%' AND pg_get_functiondef(oid) NOT LIKE '%journal_entry_id%' FROM pg_proc WHERE proname='hx_assert_journal_balanced'"
`;

const c = new Client();
c.on("ready", () => {
  c.sftp((err, sftp) => {
    if (err) throw err;
    sftp.fastPut(sqlFile, `${appDir}/supabase/migrations/20261204_flame9_cafe_panel_hardening.sql`, (e) => {
      if (e) throw e;
      console.log("uploaded hardening migration");
      c.exec("bash -s", (e2, stream) => {
        stream.on("data", (d) => process.stdout.write(d));
        stream.stderr.on("data", (d) => process.stderr.write(d));
        stream.on("close", (code) => {
          c.end();
          process.exit(code ?? 0);
        });
        stream.end(remote);
      });
    });
  });
});
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 180000 });