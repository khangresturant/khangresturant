import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const required = JSON.parse(
  fs.readFileSync(path.join(root, "scripts/flame9-cafe-panel-required.json"), "utf8")
).columns;

const auditSql = required
  .map(
    ([t, c]) => `SELECT '${t}.${c}' AS missing WHERE NOT EXISTS (
  SELECT 1 FROM information_schema.columns ic
  WHERE ic.table_schema='public' AND ic.table_name='${t}' AND ic.column_name='${c}'
)`
  )
  .join("\nUNION ALL\n");

const fnCheck = `
SELECT CASE
  WHEN pg_get_functiondef(oid) LIKE '%journal_entry_id%' THEN 'BAD_hx_assert_still_journal_entry_id'
  WHEN pg_get_functiondef(oid) LIKE '%entry_id%' THEN 'OK_hx_assert_entry_id'
  ELSE 'UNKNOWN_hx_assert'
END FROM pg_proc WHERE proname='hx_assert_journal_balanced' LIMIT 1;
`;

const remote = `echo "=== Flame9 cafe panel column gaps ==="
docker exec flame9-db-1 psql -U postgres -t -A -c "${auditSql.replace(/\s+/g, " ")}"
echo "=== GL balance trigger ==="
docker exec flame9-db-1 psql -U postgres -t -A -c "${fnCheck.replace(/\s+/g, " ")}"
`;

const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });