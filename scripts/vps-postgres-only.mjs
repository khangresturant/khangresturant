/**
 * Flame 9 server: always use main VPS PostgreSQL + theaccounts Supabase (from .env.local).
 * App does not rely on empty flame9-docker-db for menu/POS.
 */
import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = fs.readFileSync(path.join(root, ".env.local"), "utf8");
const pick = (k) => env.match(new RegExp(`^${k}=(.+)$`, "m"))?.[1]?.replace(/^["']|["']$/g, "") || "";
const esc = (s) => s.replace(/'/g, "'\\''");

const supaUrl = pick("NEXT_PUBLIC_SUPABASE_URL");
const anon = pick("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const service = pick("SUPABASE_SERVICE_ROLE_KEY");
const dbUrl = pick("DIRECT_DATABASE_URL") || pick("DATABASE_URL");
const shopId = "0e83faa2-26f9-4776-886c-f593f0f19dc7";

const bash = `set -e
cd /home/falconswift-flame9/cafe-flame9
ENV=docker/.env
touch "$ENV"
sed -i 's/\\r$//' "$ENV"
grep -v '^JWT_EXPIRY=.*PUBLIC_MENU' "$ENV" > /tmp/env.clean || cp "$ENV" /tmp/env.clean
mv /tmp/env.clean "$ENV"

upsert() { grep -q "^\$1=" "$ENV" && sed -i "s|^\$1=.*|\$1=\$2|" "$ENV" || echo "\$1=\$2" >> "$ENV"; }

upsert APP_PORT 5678
upsert KONG_HTTP_PORT 8100
upsert JWT_EXPIRY 3600
upsert SITE_URL https://flame9.falconswift.online
upsert NEXT_PUBLIC_USE_LOCAL_SQLITE false
upsert NEXT_PUBLIC_USE_MOCK false
upsert NEXT_PUBLIC_BRAND flame9
upsert PUBLIC_MENU_SHOP_ID ${shopId}
upsert NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID ${shopId}
upsert NEXT_PUBLIC_SUPABASE_URL '${esc(supaUrl)}'
upsert API_EXTERNAL_URL '${esc(supaUrl)}'
upsert NEXT_PUBLIC_SUPABASE_ANON_KEY '${esc(anon)}'
upsert ANON_KEY '${esc(anon)}'
upsert SERVICE_ROLE_KEY '${esc(service)}'
upsert SUPABASE_SERVICE_ROLE_KEY '${esc(service)}'
upsert DATABASE_URL '${esc(dbUrl)}'
upsert DIRECT_DATABASE_URL '${esc(dbUrl)}'
upsert SUPABASE_DB_URL '${esc(dbUrl)}'

echo "=== effective app DB/API ==="
grep -E '^(NEXT_PUBLIC_SUPABASE_URL|DATABASE_URL|PUBLIC_MENU|NEXT_PUBLIC_USE_LOCAL)' "$ENV"

docker compose -f docker/docker-compose.yml --env-file "$ENV" build app
docker compose -f docker/docker-compose.yml --env-file "$ENV" up -d --force-recreate app
sleep 15
curl -s -m 45 "http://127.0.0.1:5678/api/public/restaurant-menu?shop=${shopId}" | head -c 350
echo
curl -s -o /dev/null -w "menu_page:%{http_code}\\n" "http://127.0.0.1:5678/public/menu?shop=${shopId}"
docker compose -f docker/docker-compose.yml ps app
`;

const files = [
  "docker/docker-compose.yml",
  "src/lib/restaurant/public-menu-shop.ts",
  "src/app/dashboard/restaurant/qr/page.tsx",
];

const c = new Client();
c.on("ready", () =>
  c.sftp((err, sftp) => {
    if (err) throw err;
    (async () => {
      for (const f of files) {
        await new Promise((res, rej) =>
          sftp.fastPut(path.join(root, f), `/home/falconswift-flame9/cafe-flame9/${f}`, (e) =>
            e ? rej(e) : res()
          )
        );
      }
      c.exec(bash, (e, s) => {
        s.on("data", (d) => process.stdout.write(d));
        s.stderr.on("data", (d) => process.stderr.write(d));
        s.on("close", (code) => {
          c.end();
          process.exit(code ?? 0);
        });
      });
    })();
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 600000 });