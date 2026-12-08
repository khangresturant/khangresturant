/** Apply one migration file on VPS via sudo docker exec psql. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "ssh2";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/flame9-apply-one-migration.mjs 20261218_hx_ensure_no_confirmed_at.sql");
  process.exit(1);
}

const sql = fs.readFileSync(path.join(root, "supabase/migrations", file), "utf8");
const b64 = Buffer.from(sql, "utf8").toString("base64");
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

const pass = load("DEPLOY_PASS");
const sudoPass = load("DEPLOY_ROOT_PASS") || pass;

const remote = `set -e
export SUDO_PASS='${sudoPass.replace(/'/g, "'\\''")}'
cd ${gitSrc}
git fetch origin main && git reset --hard origin/main
if sudo -n true 2>/dev/null; then S=sudo -n; else S="sudo -S"; fi
run() { if [ "$S" = "sudo -S" ]; then printf '%s\\n' "$SUDO_PASS" | sudo -S "$@"; else sudo -n "$@"; fi; }
DB=flame9-db-1
run docker ps --format '{{.Names}}' | grep -qx "$DB" || DB=flame9_db_1
echo "$B64" | base64 -d | run docker exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1
echo OK_${file}
`;

const c = new Client();
c.on("ready", () => {
  c.exec(`B64=${b64} ${remote}`, (err, stream) => {
    if (err) {
      console.error(err);
      process.exit(1);
    }
    stream.on("data", (d) => process.stdout.write(d));
    stream.stderr.on("data", (d) => process.stderr.write(d));
    stream.on("close", (code) => process.exit(code ?? 0));
  });
});
c.connect({
  host: load("DEPLOY_HOST") || "31.97.215.18",
  username: load("DEPLOY_USER") || "falconswift-flame9",
  password: pass,
  readyTimeout: 120000,
});