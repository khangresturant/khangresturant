/** Root: sync key files + docker compose up on port 5678 */
import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.join(root, "..");
const host = process.env.DEPLOY_HOST || "31.97.215.18";
const user = process.env.DEPLOY_USER || "root";
const password = process.env.DEPLOY_PASS;
const appDir = "/home/falconswift-flame9/cafe-flame9";

if (!password) process.exit(1);

const files = [
  "src/app/layout.tsx",
  "src/app/login/page.tsx",
  "src/app/globals.css",
  "src/lib/pharma/drap-medicines.ts",
  "src/lib/pharma/drap-master-medicines.empty.json",
  "docker/docker-compose.yml",
  "docker/Dockerfile",
  "docker/Dockerfile.migrate",
  "docker/kong.yml",
  "scripts/docker-migrate-all.mjs",
  "scripts/apply-supabase-migrations.mjs",
  "deploy_restaurant_schema.js",
  "supabase/migrations/20260927_party_soft_delete_trash.sql",
];

const bash = `set -e
APP="${appDir}"
cd "$APP"
ENV="$APP/docker/.env"
test -f "$ENV" || cp "$APP/docker/env.example" "$ENV"
grep -q '^APP_PORT=' "$ENV" || echo 'APP_PORT=5678' >> "$ENV"
sed -i 's|^APP_PORT=.*|APP_PORT=5678|' "$ENV"
sed -i 's|^KONG_HTTP_PORT=.*|KONG_HTTP_PORT=8100|' "$ENV" 2>/dev/null || echo 'KONG_HTTP_PORT=8100' >> "$ENV"
sed -i 's|NEXT_PUBLIC_SUPABASE_URL=.*|NEXT_PUBLIC_SUPABASE_URL=http://31.97.215.18:8100|' "$ENV"
sed -i 's|API_EXTERNAL_URL=.*|API_EXTERNAL_URL=http://31.97.215.18:8100|' "$ENV"
sed -i 's|SITE_URL=.*|SITE_URL=https://flame9.falconswift.online|' "$ENV"
docker compose -f docker/docker-compose.yml --env-file docker/.env build --no-cache app migrate
docker compose -f docker/docker-compose.yml --env-file docker/.env run --rm migrate
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate auth rest app
docker compose -f docker/docker-compose.yml ps
sleep 5
curl -s -o /dev/null -w "app:%{http_code}\\n" http://127.0.0.1:5678/ || true
`;

function put(sftp, local, remote) {
  return new Promise((res, rej) => {
    sftp.mkdir(path.posix.dirname(remote), { mode: 0o755 }, () => {
      fs.createReadStream(local).pipe(sftp.createWriteStream(remote)).on("close", res).on("error", rej);
    });
  });
}

const conn = new Client();
conn.on("ready", () => {
  conn.sftp(async (err, sftp) => {
    if (err) throw err;
    for (const f of files) {
      const l = path.join(appRoot, f);
      if (!fs.existsSync(l)) continue;
      await put(sftp, l, `${appDir}/${f}`);
    }
    conn.exec("bash -s", (e, s) => {
      s.on("data", (d) => process.stdout.write(d));
      s.stderr.on("data", (d) => process.stderr.write(d));
      s.on("close", (c) => {
        conn.end();
        process.exit(c ?? 0);
      });
      s.end(bash);
    });
  });
}).on("error", (e) => {
  console.error(e);
  process.exit(1);
}).connect({ host, username: user, password, readyTimeout: 120000 });