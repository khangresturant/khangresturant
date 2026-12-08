/**
 * Copy live theaccounts Postgres (from local .env.local URLs) → flame9 Docker Postgres.
 * Includes Flame 6 shop data and full public + auth schemas.
 */
import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";

function readLocalEnv() {
  const text = fs.readFileSync(path.join(root, ".env.local"), "utf8");
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))
      v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

const env = readLocalEnv();
const sourceUrl = env.DIRECT_DATABASE_URL || env.DATABASE_URL;
const deployPass = process.env.DEPLOY_PASS;
if (!deployPass || !sourceUrl) {
  console.error("Need DEPLOY_PASS and DIRECT_DATABASE_URL in .env.local");
  process.exit(1);
}

const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const service = env.SUPABASE_SERVICE_ROLE_KEY || "";
const platformShop = env.NEXT_PUBLIC_PLATFORM_SHOP_ID || "";

const esc = (s) => s.replace(/'/g, "'\\''");

const bash = `set -e
cd ${appDir}
DUMP=/tmp/theaccounts-to-flame9.sql
SOURCE='${esc(sourceUrl)}'

echo "[1/6] Dump source DB (public + auth) via PG17 docker client..."
docker run --rm --network host -e SOURCE="$SOURCE" -v /tmp:/tmp postgres:17 \\
  bash -c 'pg_dump "$SOURCE" -Fp --no-owner --no-acl --schema=public --schema=auth -f /tmp/theaccounts-to-flame9.sql'
ls -lh "$DUMP"

echo "[2/6] Stop flame9 app layer..."
docker compose -f docker/docker-compose.yml --env-file docker/.env stop app auth rest kong 2>/dev/null || true

echo "[3/6] Replace schemas in flame9-db..."
docker exec flame9-db-1 psql -U postgres -v ON_ERROR_STOP=1 <<'EOSQL'
DROP SCHEMA IF EXISTS public CASCADE;
DROP SCHEMA IF EXISTS auth CASCADE;
CREATE SCHEMA public;
CREATE SCHEMA auth;
ALTER SCHEMA auth OWNER TO supabase_auth_admin;
GRANT ALL ON SCHEMA public TO postgres;
GRANT ALL ON SCHEMA public TO public;
GRANT USAGE ON SCHEMA auth TO postgres;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
EOSQL

echo "[4/6] psql restore into flame9-db (PG15)..."
docker exec -i flame9-db-1 psql -U postgres -d postgres -v ON_ERROR_STOP=0 < "$DUMP" 2>&1 | tail -25

echo "[5/6] Flame 6 / shop counts..."
docker exec flame9-db-1 psql -U postgres -t -c "SELECT COUNT(*) FROM public.shops;"
docker exec flame9-db-1 psql -U postgres -t -c "SELECT COUNT(*) FROM public.products WHERE shop_id = '0e83faa2-26f9-4776-886c-f593f0f19dc7';"

echo "[6/6] docker/.env keys from .env.local..."
sed -i 's/\\r$//' docker/.env
sed -i "s|^ANON_KEY=.*|ANON_KEY=${esc(anon)}|" docker/.env || echo "ANON_KEY=${esc(anon)}" >> docker/.env
sed -i "s|^SERVICE_ROLE_KEY=.*|SERVICE_ROLE_KEY=${esc(service)}|" docker/.env || echo "SERVICE_ROLE_KEY=${esc(service)}" >> docker/.env
sed -i "s|^NEXT_PUBLIC_SUPABASE_ANON_KEY=.*|NEXT_PUBLIC_SUPABASE_ANON_KEY=${esc(anon)}|" docker/.env
grep -q '^JWT_SECRET=' docker/.env || echo 'JWT_SECRET=f25d3abd0eb0c3f2a31e45745cda5bd2f25d3abd0eb0c3f2a31e45745cda5bd2' >> docker/.env

docker compose -f docker/docker-compose.yml --env-file docker/.env run --rm migrate 2>&1 | tail -15 || true
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate auth rest app kong
sleep 20
curl -s -o /dev/null -w "app:%{http_code}\\n" http://127.0.0.1:5678/login
docker compose -f docker/docker-compose.yml ps
rm -f "$DUMP"
echo DONE
`;

const c = new Client();
c.on("ready", () =>
  c.exec(bash, (err, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stdout.write(d));
    s.on("close", (code) => {
      c.end();
      process.exit(code ?? 0);
    });
  })
).connect({ host: "31.97.215.18", username: "root", password: deployPass, readyTimeout: 600000 });