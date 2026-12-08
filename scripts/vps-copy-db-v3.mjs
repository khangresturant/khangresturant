import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const envText = fs.readFileSync(path.join(root, ".env.local"), "utf8");
const sourceUrl = envText.match(/^DIRECT_DATABASE_URL=(.+)$/m)?.[1]?.replace(/^["']|["']$/g, "") || "";

const bash = `set -e
cd /home/falconswift-flame9/cafe-flame9
SOURCE='${sourceUrl.replace(/'/g, "'\\''")}'
DUMP=/tmp/theaccounts-to-flame9.dump
PW=$(grep '^POSTGRES_PASSWORD=' docker/.env | head -1 | cut -d= -f2- | tr -d '\\r')

if [ ! -f "$DUMP" ] || [ ! -s "$DUMP" ]; then
  echo "creating dump..."
  docker run --rm --network host -e SOURCE="$SOURCE" -v /tmp:/tmp postgres:17 \\
    bash -c 'pg_dump "$SOURCE" -Fc --no-owner --no-acl --schema=public --schema=auth -f /tmp/theaccounts-to-flame9.dump'
fi
ls -lh "$DUMP"

docker compose -f docker/docker-compose.yml --env-file docker/.env stop app auth rest kong

docker exec flame9-db-1 psql -U postgres -d postgres -v ON_ERROR_STOP=0 <<'EOSQL'
DROP SCHEMA IF EXISTS public CASCADE;
DROP SCHEMA IF EXISTS auth CASCADE;
CREATE SCHEMA public;
CREATE SCHEMA auth;
ALTER SCHEMA auth OWNER TO supabase_auth_admin;
GRANT ALL ON SCHEMA public TO postgres, public;
GRANT ALL ON SCHEMA auth TO supabase_auth_admin;
GRANT USAGE ON SCHEMA auth TO postgres, anon, authenticated, service_role;
EOSQL

echo "pg_restore via PG17 client..."
PGPASSWORD="$PW" docker run --rm --network flame9_default -e PGPASSWORD="$PW" -v /tmp:/tmp postgres:17 \\
  pg_restore -h db -U postgres -d postgres --no-owner --no-acl -v /tmp/theaccounts-to-flame9.dump 2>&1 | tail -25

echo "counts:"
docker exec flame9-db-1 psql -U postgres -t -c "SELECT COUNT(*) FROM public.shops;"
docker exec flame9-db-1 psql -U postgres -t -c "SELECT COUNT(*) FROM public.products WHERE shop_id = '0e83faa2-26f9-4776-886c-f593f0f19dc7';"

docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate auth rest app kong
sleep 12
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
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 600000 });