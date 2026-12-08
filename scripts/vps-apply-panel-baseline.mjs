import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const sqlFile = path.join(root, "supabase/migrations/20261203_flame9_panel_schema_baseline.sql");
const sql = fs.readFileSync(sqlFile, "utf8");

const audit = `
SELECT 'rpc' AS kind, proname AS name FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND proname IN ('atomic_receive_purchase','receive_purchase','pos_checkout')
UNION ALL
SELECT 'missing_col', table_name || '.' || column_name
FROM (
  VALUES
    ('user_profiles','phone'),
    ('user_profiles','active_shop_id'),
    ('purchase_orders','supplier_name'),
    ('shops','default_tax_rate'),
    ('invoice_items','custom_name')
) AS need(t,c)
WHERE NOT EXISTS (
  SELECT 1 FROM information_schema.columns ic
  WHERE ic.table_schema='public' AND ic.table_name=need.t AND ic.column_name=need.c
);
`;

const remote = `set -e
cd ${appDir}
mkdir -p supabase/migrations
`;

const c = new Client();
c.on("ready", () => {
  c.sftp((err, sftp) => {
    if (err) throw err;
    (async () => {
      await new Promise((res, rej) =>
        sftp.fastPut(sqlFile, `${appDir}/supabase/migrations/20261203_flame9_panel_schema_baseline.sql`, (e) =>
          e ? rej(e) : res()
        )
      );
      console.log("uploaded migration");
      c.exec("bash -s", (e2, stream) => {
        stream.on("data", (d) => process.stdout.write(d));
        stream.stderr.on("data", (d) => process.stderr.write(d));
        stream.on("close", (code) => {
          c.end();
          process.exit(code ?? 0);
        });
        stream.end(
          `docker exec -i flame9-db-1 psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<'EOSQL'\n${sql}\nEOSQL\n` +
            `docker exec flame9-db-1 psql -U postgres -t -A -c "INSERT INTO public.schema_migrations (filename) VALUES ('20261203_flame9_panel_schema_baseline.sql') ON CONFLICT DO NOTHING;" 2>/dev/null || true\n` +
            `docker exec flame9-db-1 psql -U postgres -c "SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND proname IN ('atomic_receive_purchase','receive_purchase');"\n`
        );
      });
    })().catch((e) => {
      console.error(e);
      process.exit(1);
    });
  });
});
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });