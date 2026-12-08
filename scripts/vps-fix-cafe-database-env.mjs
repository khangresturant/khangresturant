import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ex = fs.readFileSync(path.join(root, "docker", "env.example"), "utf8");
const pick = (k) => ex.match(new RegExp(`^${k}=(.+)$`, "m"))?.[1]?.trim() || "";
const jwt = pick("JWT_SECRET");
const anon = pick("ANON_KEY");
const service = pick("SERVICE_ROLE_KEY");
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const esc = (s) => s.replace(/'/g, "'\\''");

const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
ENV=docker/.env
cp -a "$ENV" "$ENV.bak.$(date +%s)"
PW=$(grep '^POSTGRES_PASSWORD=' "$ENV" | cut -d= -f2- | tr -d '\\r')
if [ -z "$PW" ]; then echo "FATAL: POSTGRES_PASSWORD missing in docker/.env"; exit 1; fi
upsert() { k="$1"; v="$2"; grep -q "^$k=" "$ENV" && sed -i "s|^$k=.*|$k=$v|" "$ENV" || echo "$k=$v" >> "$ENV"; }
upsert JWT_SECRET '${esc(jwt)}'
upsert JWT_EXPIRY 3600
upsert ANON_KEY '${esc(anon)}'
upsert NEXT_PUBLIC_SUPABASE_ANON_KEY '${esc(anon)}'
upsert SERVICE_ROLE_KEY '${esc(service)}'
upsert SUPABASE_SERVICE_ROLE_KEY '${esc(service)}'
upsert KONG_HTTP_PORT 8100
upsert APP_PORT 5678
upsert NEXT_PUBLIC_USE_LOCAL_SQLITE false
upsert NEXT_PUBLIC_USE_MOCK false
upsert NEXT_PUBLIC_BRAND flame9
upsert PUBLIC_MENU_SHOP_ID ${shop}
upsert NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID ${shop}
upsert SITE_URL https://flame9.falconswift.online
upsert API_EXTERNAL_URL https://flame9.falconswift.online/supabase
upsert NEXT_PUBLIC_SUPABASE_URL https://flame9.falconswift.online/supabase
upsert ADDITIONAL_REDIRECT_URLS 'https://flame9.falconswift.online,http://127.0.0.1:5678'
DBURL="postgresql://postgres:\${PW}@db:5432/postgres"
upsert DATABASE_URL "$DBURL"
upsert DIRECT_DATABASE_URL "$DBURL"
upsert SUPABASE_DB_URL "$DBURL"
echo "=== rebuild app (bakes NEXT_PUBLIC_*) ==="
docker compose -f docker/docker-compose.yml --env-file "$ENV" build app
docker compose -f docker/docker-compose.yml --env-file "$ENV" up -d --force-recreate auth rest kong app
sleep 15
echo "=== smoke ==="
ANON=$(grep '^ANON_KEY=' "$ENV" | cut -d= -f2-)
curl -s -m 15 -o /dev/null -w "rest_shops:%{http_code}\\n" "http://127.0.0.1:8100/rest/v1/shops?select=id&limit=1" -H "apikey: $ANON"
curl -sk -m 20 -o /dev/null -w "menu:%{http_code}\\n" "https://flame9.falconswift.online/api/public/restaurant-menu?shop=${shop}"
curl -sk -m 15 -o /dev/null -w "login:%{http_code}\\n" "https://flame9.falconswift.online/login"
docker exec flame9-app-1 printenv NEXT_PUBLIC_SUPABASE_URL
docker exec flame9-app-1 printenv DATABASE_URL | sed 's/:[^:@]*@/:***@/'
`;

const c = new Client();
c.on("ready", () =>
  c.exec("bash -s", (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
  }).on("error", (e) => {
    console.error(e);
    process.exit(1);
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 900000 });