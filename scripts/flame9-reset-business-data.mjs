/**
 * SSH (deploy user + sudo): apply reset SQL + wipe Flame 9 transactional data.
 * .env.local: DEPLOY_PASS; optional DEPLOY_ROOT_PASS for sudo -S
 * FLAME9_RESET_CONFIRM=YES_RESET_FLAME9 required.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "ssh2";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const gitSrc = "/home/falconswift-flame9/flame9-src";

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
const deployUser = load("DEPLOY_USER") || "falconswift-flame9";
const deployPass = load("DEPLOY_PASS");
const sudoPass = (load("DEPLOY_ROOT_PASS") || deployPass || "").replace(/'/g, "'\\''");
const shopOverride = (load("FLAME9_RESET_SHOP_ID") || process.env.FLAME9_RESET_SHOP_ID || "").replace(
  /'/g,
  "'\\''"
);
const confirm = load("FLAME9_RESET_CONFIRM") || process.env.FLAME9_RESET_CONFIRM || "";

const migLocal = path.join(root, "supabase/migrations/20261225_flame9_reset_business_data.sql");
if (!fs.existsSync(migLocal)) {
  console.error("Missing", migLocal);
  process.exit(1);
}

if (!deployPass) {
  console.error("Set DEPLOY_PASS in .env.local");
  process.exit(1);
}
if (confirm !== "YES_RESET_FLAME9") {
  console.error("Refusing: set FLAME9_RESET_CONFIRM=YES_RESET_FLAME9");
  process.exit(1);
}

const migSql = fs.readFileSync(migLocal, "utf8");

const remoteRoot = `set -e
export SUDO_PASS='${sudoPass}'
export FLAME9_RESET_CONFIRM=YES_RESET_FLAME9
${shopOverride ? `export FLAME9_RESET_SHOP_ID='${shopOverride}'` : ""}
if docker ps >/dev/null 2>&1; then D=docker; elif sudo -n true 2>/dev/null; then D="sudo -n docker"; else D="sudo -S docker"; fi
run_sudo() {
  if [ "$D" = "sudo -S docker" ]; then
    printf '%s\\n' "$SUDO_PASS" | sudo -S docker "$@"
  elif [ "$D" = "sudo -n docker" ]; then
    sudo -n docker "$@"
  else
    docker "$@"
  fi
}
DB=flame9-db-1
run_sudo ps --format '{{.Names}}' | grep -qx "$DB" || DB=flame9_db_1
run_sudo ps --format '{{.Names}}' | grep -qx "$DB" || { echo NO_DB_CONTAINER; exit 2; }
echo "=== Applying flame9_reset_business_data ==="
run_sudo exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<'EOSQL'
${migSql}
EOSQL
SHOP_ID="\${FLAME9_RESET_SHOP_ID:-}"
if [ -z "$SHOP_ID" ]; then
  SHOP_ID="$(run_sudo exec flame9-app-1 printenv NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID 2>/dev/null || true)"
fi
if [ -z "$SHOP_ID" ]; then
  SHOP_ID="$(run_sudo exec flame9-rest-1 printenv NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID 2>/dev/null || true)"
fi
if [ -z "$SHOP_ID" ]; then
  echo ERROR: shop id not found
  exit 1
fi
echo "=== wipe shop=$SHOP_ID ==="
run_sudo exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "SELECT public.flame9_reset_business_data('$SHOP_ID'::uuid);"
echo "=== Done ==="
`;

// Fix accidental escaping of shell vars in heredoc tail
const remote = remoteRoot.replace('SHOP_ID="\\${FLAME9_RESET_SHOP_ID:-}"', 'SHOP_ID="${FLAME9_RESET_SHOP_ID:-}"');

function runAs(user, password, script) {
  return new Promise((resolve, reject) => {
    const c = new Client();
    c.on("ready", () => {
      console.log(`[reset] ${user}@${host}`);
      c.exec(script, (err, s) => {
        if (err) return reject(err);
        s.on("data", (d) => process.stdout.write(d));
        s.stderr.on("data", (d) => process.stderr.write(d));
        s.on("close", (code) => resolve(code ?? 0));
      });
    });
    c.on("error", reject);
    c.connect({ host, port: 22, username: user, password, readyTimeout: 120000 });
  });
}

const rootPass = load("DEPLOY_ROOT_PASS") || deployPass;

(async () => {
  try {
    let code = await runAs("root", rootPass, remote).catch(() => -1);
    if (code === 0) process.exit(0);
    code = await runAs(deployUser, deployPass, remote);
    process.exit(code);
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
})();