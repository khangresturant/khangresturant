import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmpl = fs.readFileSync(path.join(root, "docker", "env.production.flame9.example"), "utf8");
const ex = fs.readFileSync(path.join(root, "docker", "env.example"), "utf8");
const pick = (k) => ex.match(new RegExp(`^${k}=(.+)$`, "m"))?.[1]?.trim() || "";

const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const lines = [
  "APP_PORT=5678",
  "KONG_HTTP_PORT=8100",
  "SITE_URL=https://flame9.falconswift.online",
  "NEXT_PUBLIC_USE_LOCAL_SQLITE=false",
  "NEXT_PUBLIC_USE_MOCK=false",
  "NEXT_PUBLIC_BRAND=flame9",
  `PUBLIC_MENU_SHOP_ID=${shop}`,
  `NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID=${shop}`,
  "NEXT_PUBLIC_SUPABASE_URL=https://flame9.falconswift.online/supabase",
  "API_EXTERNAL_URL=https://flame9.falconswift.online/supabase",
  `ANON_KEY=${pick("ANON_KEY")}`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY=${pick("ANON_KEY")}`,
  `SERVICE_ROLE_KEY=${pick("SERVICE_ROLE_KEY")}`,
  `SUPABASE_SERVICE_ROLE_KEY=${pick("SERVICE_ROLE_KEY")}`,
  `JWT_SECRET=${pick("JWT_SECRET")}`,
  "JWT_EXPIRY=3600",
  "DISABLE_SIGNUP=false",
  "PUBLIC_MENU_SITE_HOST=flame9.falconswift.online",
  "ADDITIONAL_REDIRECT_URLS=https://flame9.falconswift.online,http://127.0.0.1:5678",
];

const remoteHeader = `set -e
cd /home/falconswift-flame9/cafe-flame9
OLDPW=$(grep '^POSTGRES_PASSWORD=' docker/.env 2>/dev/null | cut -d= -f2- | tr -d '\\r' | head -1)
[ -n "$OLDPW" ] || OLDPW=your-super-secret-postgres-password-min-16-chars
cp -a docker/.env "docker/.env.broken.$(date +%s)" 2>/dev/null || true
cat > docker/.env <<'ENVEOF'
${lines.join("\n")}
POSTGRES_PASSWORD=__POSTGRES_PASSWORD__
DATABASE_URL=postgresql://postgres:__POSTGRES_PASSWORD__@db:5432/postgres
DIRECT_DATABASE_URL=postgresql://postgres:__POSTGRES_PASSWORD__@db:5432/postgres
SUPABASE_DB_URL=postgresql://postgres:__POSTGRES_PASSWORD__@db:5432/postgres
ENVEOF
sed -i "s|__POSTGRES_PASSWORD__|$OLDPW|g" docker/.env
echo repaired_lines:$(wc -l < docker/.env)
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate auth kong app
sleep 10
docker ps --filter name=flame9-auth --format "{{.Status}}"
`;

const remote = remoteHeader.replace("__POSTGRES_PASSWORD__", "${OLDPW}"); // wrong - use bash only

// Build remote without node substituting password
const remote2 = `set -e
cd /home/falconswift-flame9/cafe-flame9
OLDPW=$(grep '^POSTGRES_PASSWORD=' docker/.env.bak.* 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '\\r')
if [ -z "$OLDPW" ]; then OLDPW=$(grep POSTGRES_PASSWORD docker/.env.broken.* 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '\\r'); fi
if [ -z "$OLDPW" ]; then OLDPW=$(docker exec flame9-db-1 printenv POSTGRES_PASSWORD 2>/dev/null | tr -d '\\r'); fi
if [ -z "$OLDPW" ]; then OLDPW=your-super-secret-postgres-password-min-16-chars; fi
cp -a docker/.env "docker/.env.broken.$(date +%s)" 2>/dev/null || true
cat > docker/.env <<'ENVEOF'
${lines.join("\n")}
ENVEOF
echo "POSTGRES_PASSWORD=$OLDPW" >> docker/.env
echo "DATABASE_URL=postgresql://postgres:$OLDPW@db:5432/postgres" >> docker/.env
echo "DIRECT_DATABASE_URL=postgresql://postgres:$OLDPW@db:5432/postgres" >> docker/.env
echo "SUPABASE_DB_URL=postgresql://postgres:$OLDPW@db:5432/postgres" >> docker/.env
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate auth kong app
sleep 12
docker ps --filter name=flame9-auth --format "auth {{.Status}}"
curl -sk -m 15 -o /dev/null -w "login:%{http_code}\\n" https://flame9.falconswift.online/login
`;

const c = new Client();
c.on("ready", () =>
  c.exec(remote2, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 180000 });