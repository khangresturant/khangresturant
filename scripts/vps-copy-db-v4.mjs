/**
 * Continue copy: PG17 → flame9-db using INSERT-format dump (PG15-safe).
 */
import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const envText = fs.readFileSync(path.join(root, ".env.local"), "utf8");
const pick = (k) => envText.match(new RegExp(`^${k}=(.+)$`, "m"))?.[1]?.replace(/^["']|["']$/g, "") || "";

const sourceUrl = pick("DIRECT_DATABASE_URL") || pick("DATABASE_URL");
const anon = pick("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const service = pick("SUPABASE_SERVICE_ROLE_KEY");
const esc = (s) => s.replace(/'/g, "'\\''");

const bash = `set -e
cd /home/falconswift-flame9/cafe-flame9
SOURCE='${esc(sourceUrl)}'
SQL=/tmp/theaccounts-inserts.sql
PW=$(grep '^POSTGRES_PASSWORD=' docker/.env | head -1 | cut -d= -f2- | tr -d '\\r')
FLAME6=0e83faa2-26f9-4776-886c-f593f0f19dc7

echo "[1] INSERT dump (public+auth) — may take a few minutes..."
docker run --rm --network host -e SOURCE="$SOURCE" -v /tmp:/tmp postgres:17 \\
  bash -c 'pg_dump "$SOURCE" -Fp --inserts --rows-per-insert=100 --no-owner --no-acl --schema=public --schema=auth -f /tmp/theaccounts-inserts.sql'
ls -lh "$SQL"

docker compose -f docker/docker-compose.yml --env-file docker/.env stop app auth rest kong

echo "[2] reset public+auth..."
docker exec flame9-db-1 psql -U postgres -d postgres -v ON_ERROR_STOP=0 -c "DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS auth CASCADE;"
docker exec flame9-db-1 psql -U postgres -d postgres -v ON_ERROR_STOP=0 -c "CREATE SCHEMA public; CREATE SCHEMA auth; GRANT ALL ON SCHEMA public TO postgres, public; GRANT USAGE ON SCHEMA auth TO postgres, anon, authenticated, service_role;"

echo "[3] load SQL..."
docker exec -i flame9-db-1 psql -U postgres -d postgres -v ON_ERROR_STOP=0 < "$SQL" 2>&1 | tail -15

echo "[4] counts"
docker exec flame9-db-1 psql -U postgres -c "SELECT COUNT(*) AS shops FROM public.shops;"
docker exec flame9-db-1 psql -U postgres -c "SELECT COUNT(*) AS flame6_products FROM public.products WHERE shop_id = '$FLAME6'::uuid;"
docker exec flame9-db-1 psql -U postgres -c "SELECT COUNT(*) AS auth_users FROM auth.users;"

sed -i 's/\\r$//' docker/.env
sed -i "s|^ANON_KEY=.*|ANON_KEY=${esc(anon)}|" docker/.env
sed -i "s|^SERVICE_ROLE_KEY=.*|SERVICE_ROLE_KEY=${esc(service)}|" docker/.env
sed -i "s|^NEXT_PUBLIC_SUPABASE_ANON_KEY=.*|NEXT_PUBLIC_SUPABASE_ANON_KEY=${esc(anon)}|" docker/.env

docker compose -f docker/docker-compose.yml --env-file docker/.env run --rm migrate 2>&1 | tail -8 || true
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate auth rest app kong
sleep 12
curl -s -o /dev/null -w "app:%{http_code}\\n" http://127.0.0.1:5678/login
docker compose -f docker/docker-compose.yml ps
`;

const c = new Client();
c.on("ready", () =>
  c.exec(bash, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stdout.write(d));
    s.on("close", (x) => {
      c.end();
      process.exit(x ?? 0);
    });
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 900000 });