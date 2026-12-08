/**
 * Root SSH: patch files + docker compose build/up on VPS.
 * DEPLOY_PASS= root password
 */
import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

const host = process.env.DEPLOY_HOST || "31.97.215.18";
const user = process.env.DEPLOY_USER || "root";
const password = process.env.DEPLOY_PASS;
const appDir = "/home/falconswift-flame9/cafe-flame9";

if (!password) {
  console.error("Set DEPLOY_PASS");
  process.exit(1);
}

const uploads = [
  ["src/lib/pharma/drap-medicines.ts", `${appDir}/src/lib/pharma/drap-medicines.ts`],
  [
    "src/lib/pharma/drap-master-medicines.empty.json",
    `${appDir}/src/lib/pharma/drap-master-medicines.empty.json`,
  ],
  ["docker/Dockerfile", `${appDir}/docker/Dockerfile`],
  ["docker/Dockerfile.migrate", `${appDir}/docker/Dockerfile.migrate`],
  ["docker/docker-compose.yml", `${appDir}/docker/docker-compose.yml`],
  [
    "supabase/migrations/20260927_party_soft_delete_trash.sql",
    `${appDir}/supabase/migrations/20260927_party_soft_delete_trash.sql`,
  ],
  [
    "scripts/apply-supabase-migrations.mjs",
    `${appDir}/scripts/apply-supabase-migrations.mjs`,
  ],
  ["scripts/docker-migrate-all.mjs", `${appDir}/scripts/docker-migrate-all.mjs`],
  ["deploy_restaurant_schema.js", `${appDir}/deploy_restaurant_schema.js`],
  ["src/app/login/page.tsx", `${appDir}/src/app/login/page.tsx`],
];

function sftpPut(sftp, local, remote) {
  return new Promise((resolve, reject) => {
    const dir = path.posix.dirname(remote);
    sftp.mkdir(dir, { mode: 0o755 }, () => {
      const rs = fs.createReadStream(local);
      const ws = sftp.createWriteStream(remote);
      ws.on("close", resolve);
      ws.on("error", reject);
      rs.pipe(ws);
    });
  });
}

const remoteScript = `set -e
APP="${appDir}"
cd "$APP"
if ! swapon --show | grep -q /swapfile; then
  if [ ! -f /swapfile ]; then
    fallocate -l 4G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=4096
    chmod 600 /swapfile
    mkswap /swapfile
  fi
  swapon /swapfile || true
fi
ENV_FILE="$APP/docker/.env"
grep -q KONG_HTTP_PORT "$ENV_FILE" || echo 'KONG_HTTP_PORT=8100' >> "$ENV_FILE"
sed -i 's|API_EXTERNAL_URL=.*|API_EXTERNAL_URL=http://31.97.215.18:8100|' "$ENV_FILE" 2>/dev/null || true
sed -i 's|NEXT_PUBLIC_SUPABASE_URL=.*|NEXT_PUBLIC_SUPABASE_URL=http://31.97.215.18:8100|' "$ENV_FILE" 2>/dev/null || true
docker compose -f docker/docker-compose.yml --env-file docker/.env build migrate app
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d
docker compose -f docker/docker-compose.yml ps
echo "=== app logs (tail) ==="
docker compose -f docker/docker-compose.yml logs app --tail 15 2>/dev/null || true
echo "HTTP check:"
curl -s -o /dev/null -w "%{http_code}\\n" http://127.0.0.1:5678/ || echo "000"
echo DONE
`;

const conn = new Client();
conn
  .on("ready", () => {
    conn.sftp(async (err, sftp) => {
      if (err) return fail(err);
      try {
        for (const [rel, remote] of uploads) {
          const local = path.join(root, rel);
          if (!fs.existsSync(local)) {
            console.warn("skip missing", rel);
            continue;
          }
          console.log("upload", rel);
          await sftpPut(sftp, local, remote);
        }
        console.log("running docker on server...");
        conn.exec("bash -s", (e, stream) => {
          if (e) return fail(e);
          stream
            .on("data", (d) => process.stdout.write(d))
            .stderr.on("data", (d) => process.stderr.write(d));
          stream.on("close", (code) => {
            conn.end();
            process.exit(code ?? 0);
          });
          stream.end(remoteScript);
        });
      } catch (e) {
        fail(e);
      }
    });
  })
  .on("error", (e) => fail(e))
  .connect({ host, port: 22, username: user, password, readyTimeout: 120000 });

function fail(e) {
  console.error(e);
  process.exit(1);
}