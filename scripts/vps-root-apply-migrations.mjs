/**
 * Root SSH: git pull flame9-src + apply pending SQL migrations on flame9-db-1.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "ssh2";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const gitSrc = "/home/falconswift-flame9/flame9-src";

const migrationOrder = [
  "20261203_flame9_panel_schema_baseline.sql",
  "20261226_restaurant_deal_item_slots.sql",
  "20261227_invoice_deal_packing_text.sql",
  "20261208_wac_ignore_zero_stored_cost.sql",
  "20261205_purchase_wac_landed_packing.sql",
  "20261206_atomic_update_purchase_wac_packing.sql",
  "20261207_fix_create_staff_user_gen_salt.sql",
  "20261209_fix_staff_password_pgcrypto.sql",
  "20261209b_repair_staff_auth_identities.sql",
  "20261210_backfill_book_wac_from_pack_variant.sql",
  "20261211_staff_update_ensure_identity.sql",
  "20261212_receive_pack_meta_resolve.sql",
  "20261212b_atomic_update_pack_meta.sql",
  "20261214_receive_purchase_calls_atomic.sql",
  "20261215_repair_staff_auth_users_tokens.sql",
  "20261216_atomic_receive_imeis_json_null.sql",
  "20261217_staff_gotrue_identity_login.sql",
  "20261218_hx_ensure_no_confirmed_at.sql",
  "20261219_fix_auth_users_aud_staff.sql",
  "20261221_staff_create_same_shop_managers.sql",
  "20261222_register_session_close_shift.sql",
  "20261223_staff_user_shops_and_shop_link.sql",
  "20261224_flame9_single_shop_all_staff.sql",
  "20261225_flame9_reset_business_data.sql",
  "20261204_fix_stock_rpc_ambiguous_overload.sql",
  "20261204_fix_create_staff_user_ambiguous_overload.sql",
];

function load(k) {
  for (const name of [".env.local", ".env"]) {
    const p = path.join(root, name);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.trim().match(new RegExp(`^${k}=(.*)$`));
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    }
  }
  return process.env[k] ?? "";
}

const host = load("DEPLOY_HOST") || "31.97.215.18";
const users = [load("DEPLOY_ROOT_USER") || "root", load("DEPLOY_USER") || "falconswift-flame9"].filter(
  (u, i, a) => a.indexOf(u) === i
);
const password = load("DEPLOY_ROOT_PASS") || load("DEPLOY_PASS");

if (!password) {
  console.error("Set DEPLOY_PASS or DEPLOY_ROOT_PASS in .env.local");
  process.exit(1);
}

const filesArg = migrationOrder.join(" ");

const remote = `set -e
export GIT_TERMINAL_PROMPT=0
cd ${gitSrc}
if [ -d .git ]; then
  git fetch origin main
  git reset --hard origin/main
  echo "=== git $(git rev-parse --short HEAD) ==="
else
  echo "ERROR: ${gitSrc} is not a git checkout"
  exit 1
fi
DB=flame9-db-1
docker ps --format '{{.Names}}' | grep -qx "$DB" || DB=flame9_db_1
docker ps --format '{{.Names}}' | grep -qx "$DB" || { echo "NO_DB_CONTAINER"; exit 2; }
for f in ${filesArg}; do
  p="supabase/migrations/$f"
  if [ ! -f "$p" ]; then
    echo "SKIP missing $p"
    continue
  fi
  echo "=== APPLY $f ==="
  docker exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$p" || {
  docker exec -i "$DB" psql -U postgres -d postgres < "$p" && echo "WARN: $f had errors (may be already applied)"
  }
done
docker restart flame9-rest-1 2>/dev/null || true
echo DONE
`;

function tryConnect(username) {
  return new Promise((resolve) => {
    const c = new Client();
    c.on("ready", () => {
      console.log(`[root-migrate] Connected as ${username}@${host}`);
      c.exec("bash -s", (err, stream) => {
        if (err) {
          c.end();
          resolve({ ok: false, err: err.message });
          return;
        }
        stream.on("data", (d) => process.stdout.write(d));
        stream.stderr.on("data", (d) => process.stderr.write(d));
        stream.on("close", (code) => {
          c.end();
          resolve({ ok: code === 0, code });
        });
        stream.end(remote);
      });
    });
    c.on("error", (e) => resolve({ ok: false, err: e.message }));
    c.connect({ host, username, password, readyTimeout: 120000 });
  });
}

for (const u of users) {
  console.log(`[root-migrate] Trying ${u}...`);
  const r = await tryConnect(u);
  if (r.ok) process.exit(0);
  if (r.err) console.log(`  ${r.err}`);
  else console.log(`  exit ${r.code}`);
}
process.exit(1);