import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";

function loadDeployPass() {
  for (const name of [".env.local", ".env"]) {
    const p = path.join(root, name);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.trim().match(/^DEPLOY_PASS=(.*)$/);
      if (!m) continue;
      let v = m[1].trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      return v;
    }
  }
  return process.env.DEPLOY_PASS ?? "";
}

const password = loadDeployPass();
if (!password) {
  console.error("Set DEPLOY_PASS in .env.local");
  process.exit(1);
}

const remote = `set -e
cd ${appDir}
echo "=== Docker services ==="
docker compose -f docker/docker-compose.yml --env-file docker/.env ps 2>/dev/null || docker-compose -f docker/docker-compose.yml --env-file docker/.env ps
echo ""
echo "=== Postgres volume ==="
docker volume inspect flame9_flame9_pgdata --format 'Volume: {{.Name}} Mount: {{.Mountpoint}}' 2>/dev/null || echo "volume missing"
echo ""
echo "=== DB health + shop count ==="
docker exec flame9-db-1 psql -U postgres -d postgres -t -c "SELECT 'pg_ok' AS s, (SELECT COUNT(*) FROM shops) AS shops;" 2>/dev/null || echo "db query failed"
echo ""
echo "=== App env (postgres not sqlite) ==="
docker exec flame9-app-1 printenv NEXT_PUBLIC_USE_LOCAL_SQLITE DATABASE_URL 2>/dev/null | head -5
echo ""
echo "=== GitHub rebrand on server source ==="
grep -c "Falcon Swift" src/app/layout.tsx 2>/dev/null || echo 0
echo "=== Restaurant stock policy (bill-edit, no restore on edit) ==="
grep -c "restoreStockForInvoiceLines" src/lib/restaurant-bill-edit.ts 2>/dev/null || echo missing
echo "=== App image created ==="
docker inspect flame9-app-1 --format '{{.Created}}' 2>/dev/null
echo ""
echo "=== HTTP probe ==="
curl -s -m 20 -o /dev/null -w "localhost_5678_http=%{http_code}\\n" http://127.0.0.1:5678/login
curl -s -m 25 -o /dev/null -w "public_site_http=%{http_code}\\n" https://flame9.falconswift.online/login
`;

const conn = new Client();
conn
  .on("ready", () => {
    conn.exec("bash -s", (err, stream) => {
      if (err) throw err;
      stream.on("data", (d) => process.stdout.write(d));
      stream.stderr.on("data", (d) => process.stderr.write(d));
      stream.on("close", (code) => process.exit(code || 0));
      stream.end(remote);
    });
  })
  .on("error", (e) => {
    console.error(e);
    process.exit(1);
  })
  .connect({
    host: process.env.DEPLOY_HOST || "31.97.215.18",
    username: process.env.DEPLOY_USER || "falconswift-flame9",
    password,
    readyTimeout: 120000,
  });