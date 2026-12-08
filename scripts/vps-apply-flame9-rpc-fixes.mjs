/**
 * Apply Postgres RPC ambiguity fixes (settle stock + create_staff_user) on Flame 9.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "ssh2";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const sqlFiles = [
  "20261204_fix_stock_rpc_ambiguous_overload.sql",
  "20261204_fix_create_staff_user_ambiguous_overload.sql",
  "20261207_fix_create_staff_user_gen_salt.sql",
  "20261209_fix_staff_password_pgcrypto.sql",
  "20261209b_repair_staff_auth_identities.sql",
].map((f) => path.join(root, "supabase/migrations", f));

const sqlBundle = sqlFiles
  .map((f) => {
    if (!fs.existsSync(f)) throw new Error(`Missing migration: ${f}`);
    return fs.readFileSync(f, "utf8");
  })
  .join("\n\n");

function loadDeployEnvVar(key) {
  for (const name of [".env.local", ".env"]) {
    const p = path.join(root, name);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const m = t.match(new RegExp(`^${key}=(.*)$`));
      if (m) {
        let v = m[1].trim();
        if (
          (v.startsWith('"') && v.endsWith('"')) ||
          (v.startsWith("'") && v.endsWith("'"))
        ) {
          v = v.slice(1, -1);
        }
        return v;
      }
    }
  }
  return process.env[key] ?? "";
}

const password = loadDeployEnvVar("DEPLOY_PASS");
const user = loadDeployEnvVar("DEPLOY_USER") || "falconswift-flame9";
const host = loadDeployEnvVar("DEPLOY_HOST") || "31.97.215.18";

if (!password) {
  console.error("Set DEPLOY_PASS in .env.local");
  process.exit(1);
}

const remote = `set -e
DK="docker"
if ! docker ps >/dev/null 2>&1; then
  if sudo -n docker ps >/dev/null 2>&1; then DK="sudo docker"; else
    echo "ERROR: run on VPS root terminal (see supabase/migrations/20261204_fix_*.sql)"
    exit 1
  fi
fi
DB=""
for c in flame9-db-1 flame9_db_1; do
  if $DK ps --format '{{.Names}}' | grep -qx "$c"; then DB="$c"; break; fi
done
if [ -z "$DB" ]; then
  echo "ERROR: Postgres container not found (flame9-db-1)."
  exit 1
fi
echo "=== Applying RPC fixes on $DB ==="
$DK exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<'EOSQL'
${sqlBundle}
EOSQL
echo "=== Remaining overloads (should be one row each) ==="
$DK exec "$DB" psql -U postgres -d postgres -c "SELECT proname, pg_get_function_identity_arguments(oid) FROM pg_proc WHERE proname IN ('decrement_product_stock','increment_product_stock','create_staff_user') AND pronamespace = 'public'::regnamespace ORDER BY 1,2;"
$DK restart flame9-rest-1 2>/dev/null || true
echo OK
`;

const c = new Client();
c.on("ready", () => {
  console.log(`[sql] ${user}@${host}`);
  c.exec("bash -s", (err, stream) => {
    if (err) throw err;
    stream.on("data", (d) => process.stdout.write(d));
    stream.stderr.on("data", (d) => process.stderr.write(d));
    stream.on("close", (code) => process.exit(code ?? 0));
    stream.end(remote);
  });
});
c.on("error", (e) => {
  console.error(e.message);
  process.exit(1);
});
c.connect({
  host,
  username: user,
  password,
  readyTimeout: 120000,
});