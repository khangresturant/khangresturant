/**
 * On VPS: pg_dump from theaccounts Postgres → restore into flame9-db Docker volume.
 * Reads SOURCE_DATABASE_URL from env (pass from local .env.local when invoking).
 */
import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const sourceUrl = process.env.SOURCE_DATABASE_URL || process.env.DATABASE_URL;
const deployPass = process.env.DEPLOY_PASS;

if (!deployPass || !sourceUrl) {
  console.error("Set DEPLOY_PASS and SOURCE_DATABASE_URL");
  process.exit(1);
}

// Also sync Supabase public keys into docker/.env from local .env.local if present
function readLocalEnv() {
  const p = path.join(root, ".env.local");
  if (!fs.existsSync(p)) return {};
  const text = fs.readFileSync(p, "utf8");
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

const localEnv = readLocalEnv();
const anon = localEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const service = localEnv.SUPABASE_SERVICE_ROLE_KEY || "";
const supaUrl = localEnv.NEXT_PUBLIC_SUPABASE_URL || "";

const remote = `set -e
cd ${appDir}
DUMP=/tmp/flame9-from-theaccounts.dump
SOURCE="${sourceUrl.replace(/"/g, '\\"')}"

echo "=== test source ==="
pg_isready -d "$SOURCE" 2>/dev/null || psql "$SOURCE" -c 'SELECT 1' -t

echo "=== dump (public, auth) — may take several minutes ==="
pg_dump "$SOURCE" \\
  --format=custom \\
  --no-owner \\
  --no-acl \\
  --schema=public \\
  --schema=auth \\
  --exclude-schema=storage \\
  -f "$DUMP"

echo "=== stop app/auth/rest (keep db) ==="
docker compose -f docker/docker-compose.yml --env-file docker/.env stop app auth rest kong 2>/dev/null || true

echo "=== restore into flame9-db ==="
docker exec -i flame9-db-1 psql -U postgres -v ON_ERROR_STOP=0 -c "DROP SCHEMA IF EXISTS auth CASCADE; DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO postgres; GRANT ALL ON SCHEMA public TO public;"
docker exec -i flame9-db-1 pg_restore -U postgres -d postgres --no-owner --no-acl --verbose "$DUMP" 2>/dev/null || \\
  (echo "pg_restore in container failed — streaming restore" && pg_restore -d "postgresql://postgres:\${POSTGRES_PW}@127.0.0.1:5432/postgres" --no-owner --no-acl "$DUMP" 2>/dev/null || true)

POSTGRES_PW=$(grep -E '^POSTGRES_PASSWORD=' docker/.env | head -1 | cut -d= -f2- | tr -d '\\r')
# restore via pipe if db not on host port:
cat "$DUMP" | docker exec -i flame9-db-1 pg_restore -U postgres -d postgres --no-owner --no-acl 2>&1 | tail -20

rm -f "$DUMP"
`;

// patch docker .env with keys from theaccounts (API URL stays flame9 kong on server)
const envPatch = `set -e
cd ${appDir}
sed -i 's/\\r$//' docker/.env
grep -q '^ANON_KEY=' docker/.env && sed -i 's|^ANON_KEY=.*|ANON_KEY=${anon.replace(/'/g, "'\\''")}|' docker/.env || echo 'ANON_KEY=${anon}' >> docker/.env
grep -q '^SERVICE_ROLE_KEY=' docker/.env && sed -i 's|^SERVICE_ROLE_KEY=.*|SERVICE_ROLE_KEY=${service.replace(/'/g, "'\\''")}|' docker/.env || echo 'SERVICE_ROLE_KEY=${service}' >> docker/.env
grep -q '^NEXT_PUBLIC_SUPABASE_ANON_KEY=' docker/.env && sed -i 's|^NEXT_PUBLIC_SUPABASE_ANON_KEY=.*|NEXT_PUBLIC_SUPABASE_ANON_KEY=${anon.replace(/'/g, "'\\''")}|' docker/.env || echo 'NEXT_PUBLIC_SUPABASE_ANON_KEY=${anon}' >> docker/.env
sed -i 's|^NEXT_PUBLIC_SUPABASE_URL=.*|NEXT_PUBLIC_SUPABASE_URL=http://31.97.215.18:8100|' docker/.env
sed -i 's|^API_EXTERNAL_URL=.*|API_EXTERNAL_URL=http://31.97.215.18:8100|' docker/.env
`;

const c = new Client();
c.on("ready", () => {
  const full = envPatch + "\n" + remote + `
docker compose -f docker/docker-compose.yml --env-file docker/.env build migrate 2>/dev/null || true
docker compose -f docker/docker-compose.yml --env-file docker/.env run --rm migrate 2>/dev/null || true
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d
sleep 15
curl -s -o /dev/null -w "app:%{http_code}\\n" http://127.0.0.1:5678/login
docker compose -f docker/docker-compose.yml ps
`;
  c.exec("bash -s", (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => {
      c.end();
      process.exit(code ?? 0);
    });
    s.end(full);
  });
}).connect({ host: "31.97.215.18", username: "root", password: deployPass, readyTimeout: 300000 });