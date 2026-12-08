/**
 * Flame 9 VPS: local Docker Postgres + Kong only (no theaccounts.cloud on server).
 */
import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const shopId = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const siteHost = "flame9.falconswift.online";
const supaPublic = `https://${siteHost}/supabase`;

const envExample = fs.readFileSync(path.join(root, "docker", "env.example"), "utf8");
const pickExample = (k) => {
  const m = envExample.match(new RegExp(`^${k}=(.+)$`, "m"));
  return m?.[1]?.trim() || "";
};

const demoJwt = "super-secret-jwt-token-with-at-least-32-characters-long";
const demoAnon = pickExample("ANON_KEY");
const demoService = pickExample("SERVICE_ROLE_KEY");

if (!process.env.DEPLOY_PASS) {
  console.error("Set DEPLOY_PASS");
  process.exit(1);
}

const esc = (s) => s.replace(/'/g, "'\\''");

const remote = `set -e
cd ${appDir}
ENV=docker/.env
touch "$ENV"
sed -i 's/\\r$//' "$ENV"

upsert() { grep -q "^\$1=" "$ENV" 2>/dev/null && sed -i "s|^\$1=.*|\$1=\$2|" "$ENV" || echo "\$1=\$2" >> "$ENV"; }

POSTGRES_PW=$(grep '^POSTGRES_PASSWORD=' "$ENV" | head -1 | cut -d= -f2- | tr -d '\\r')
if [ -z "$POSTGRES_PW" ]; then POSTGRES_PW='flame9pgDockerSecret2024'; fi

upsert POSTGRES_PASSWORD "$POSTGRES_PW"
upsert JWT_SECRET '${esc(demoJwt)}'
upsert JWT_EXPIRY 3600
upsert ANON_KEY '${esc(demoAnon)}'
upsert SERVICE_ROLE_KEY '${esc(demoService)}'
upsert SUPABASE_SERVICE_ROLE_KEY '${esc(demoService)}'
upsert NEXT_PUBLIC_SUPABASE_ANON_KEY '${esc(demoAnon)}'
upsert APP_PORT 5678
upsert KONG_HTTP_PORT 8100
upsert SITE_URL https://${siteHost}
upsert API_EXTERNAL_URL '${esc(supaPublic)}'
upsert NEXT_PUBLIC_SUPABASE_URL '${esc(supaPublic)}'
upsert NEXT_PUBLIC_USE_LOCAL_SQLITE false
upsert NEXT_PUBLIC_USE_MOCK false
upsert NEXT_PUBLIC_BRAND flame9
upsert PUBLIC_MENU_SHOP_ID ${shopId}
upsert NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID ${shopId}
upsert PUBLIC_MENU_SITE_HOST ${siteHost}
LOCAL_DB="postgresql://postgres:\${POSTGRES_PW}@db:5432/postgres"
upsert DATABASE_URL "$LOCAL_DB"
upsert DIRECT_DATABASE_URL "$LOCAL_DB"
upsert SUPABASE_DB_URL "$LOCAL_DB"
upsert ADDITIONAL_REDIRECT_URLS 'https://${siteHost},http://127.0.0.1:5678'

grep -v 'theaccounts.cloud' "$ENV" | grep -v '31.97.215.18:54322' | grep -v '31.97.215.18:6543' > /tmp/env.localonly || true
mv /tmp/env.localonly "$ENV"
upsert POSTGRES_PASSWORD "$POSTGRES_PW"
upsert DATABASE_URL "$LOCAL_DB"
upsert DIRECT_DATABASE_URL "$LOCAL_DB"
upsert SUPABASE_DB_URL "$LOCAL_DB"
upsert NEXT_PUBLIC_SUPABASE_URL '${esc(supaPublic)}'
upsert API_EXTERNAL_URL '${esc(supaPublic)}'
upsert ANON_KEY '${esc(demoAnon)}'
upsert SERVICE_ROLE_KEY '${esc(demoService)}'
upsert SUPABASE_SERVICE_ROLE_KEY '${esc(demoService)}'
upsert NEXT_PUBLIC_SUPABASE_ANON_KEY '${esc(demoAnon)}'
upsert JWT_SECRET '${esc(demoJwt)}'

echo "=== effective env ==="
grep -E '^(NEXT_PUBLIC_SUPABASE_URL|DATABASE_URL|PUBLIC_MENU)' "$ENV"

NGX=/etc/nginx/sites-enabled/${siteHost}.conf
if [ -f "$NGX" ] && ! grep -q 'location /supabase/' "$NGX"; then
  perl -i -0pe 's|(  location / \\{)|  location /supabase/ {\n    proxy_pass http://127.0.0.1:8100/;\n    proxy_http_version 1.1;\n    proxy_set_header Host \\\$host;\n    proxy_set_header X-Real-IP \\\$remote_addr;\n    proxy_set_header X-Forwarded-For \\\$proxy_add_x_forwarded_for;\n    proxy_set_header X-Forwarded-Proto \\\$scheme;\n  }\n\n$1|s' "$NGX"
  nginx -t && systemctl reload nginx
  echo "nginx /supabase proxy ready"
fi

docker compose -f docker/docker-compose.yml --env-file "$ENV" run --rm migrate
for role in authenticator supabase_auth_admin; do
  docker exec flame9-db-1 psql -U postgres -c "ALTER ROLE $role WITH PASSWORD '\\$POSTGRES_PW';" || true
done
docker compose -f docker/docker-compose.yml --env-file "$ENV" up -d db auth rest kong

NET=$(docker inspect flame9-db-1 --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}' | head -1)
SEED_DB="postgresql://postgres:\${POSTGRES_PW}@db:5432/postgres"
docker run --rm --network "$NET" \\
  -v "${appDir}:/app" -w /app \\
  -e DIRECT_DATABASE_URL="$SEED_DB" -e DATABASE_URL="$SEED_DB" -e PUBLIC_MENU_SHOP_ID=${shopId} \\
  node:22-bookworm-slim bash -lc "apt-get update -qq && apt-get install -y -qq python3 make g++ >/dev/null && (test -d node_modules || npm ci) && npx tsx scripts/seed-flame9-postgres-menu.ts '${shopId}'"

docker compose -f docker/docker-compose.yml --env-file "$ENV" build app
docker compose -f docker/docker-compose.yml --env-file "$ENV" up -d --force-recreate app
sleep 15

echo "=== scan URL ==="
curl -s -m 20 "http://127.0.0.1:5678/api/public/scan-base-url" | head -c 450; echo
echo "=== menu sample ==="
curl -s -m 45 "http://127.0.0.1:5678/api/public/restaurant-menu?shop=${shopId}" | head -c 600; echo
curl -s -o /dev/null -w "menu_http:%{http_code}\\n" "https://${siteHost}/public/menu?shop=${shopId}"
echo "=== app env ==="
docker inspect flame9-app-1 --format '{{range .Config.Env}}{{println .}}{{end}}' | grep -E 'SUPABASE_URL=|DATABASE_URL=' 
`;

const uploadFiles = [
  "scripts/seed-flame9-postgres-menu.ts",
  "src/lib/local-sqlite/flame9-full-menu-catalog-seed.ts",
  "src/lib/local-sqlite/seed-data.ts",
  "src/lib/network/lan-host.ts",
  "src/app/api/public/scan-base-url/route.ts",
];

const c = new Client();
c.on("ready", () =>
  c.sftp((err, sftp) => {
    if (err) throw err;
    (async () => {
      for (const f of uploadFiles) {
        await new Promise((res, rej) =>
          sftp.fastPut(path.join(root, f), `${appDir}/${f}`, (e) => (e ? rej(e) : res()))
        );
        console.log("uploaded", f);
      }
      c.exec("bash -s", (e, s) => {
        s.on("data", (d) => process.stdout.write(d));
        s.stderr.on("data", (d) => process.stderr.write(d));
        s.on("close", (code) => {
          c.end();
          process.exit(code ?? 0);
        });
        s.end(remote);
      });
    })().catch((e) => {
      console.error(e);
      process.exit(1);
    });
  })
);
c.connect({
  host: process.env.DEPLOY_HOST || "31.97.215.18",
  username: "root",
  password: process.env.DEPLOY_PASS,
  readyTimeout: 120000,
});