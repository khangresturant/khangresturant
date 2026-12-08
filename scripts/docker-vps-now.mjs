/** Full stack reset + rebuild on VPS (root). */
import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const pw = process.env.DEPLOY_PASS;
if (!pw) process.exit(1);

const sync = ["docker/Dockerfile", "docker/docker-compose.yml", "docker/kong.yml", "scripts/docker-migrate-all.mjs"];

const remote = `set -e
cd ${appDir}
sed -i 's/\\r$//' docker/.env
grep -q '^APP_PORT=' docker/.env || echo APP_PORT=5678 >> docker/.env
sed -i 's|^APP_PORT=.*|APP_PORT=5678|' docker/.env
sed -i 's|^KONG_HTTP_PORT=.*|KONG_HTTP_PORT=8100|' docker/.env
sed -i 's|^SITE_URL=.*|SITE_URL=https://flame9.falconswift.online|' docker/.env
sed -i 's|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=flame9pgDockerSecret2024|' docker/.env
sed -i 's|^NEXT_PUBLIC_SUPABASE_URL=.*|NEXT_PUBLIC_SUPABASE_URL=http://31.97.215.18:8100|' docker/.env
sed -i 's|^API_EXTERNAL_URL=.*|API_EXTERNAL_URL=http://31.97.215.18:8100|' docker/.env
chmod -R a+rX public public/brands public/images 2>/dev/null || true
docker compose -f docker/docker-compose.yml --env-file docker/.env down
docker volume rm flame9_flame9_pgdata 2>/dev/null || true
docker compose -f docker/docker-compose.yml --env-file docker/.env build --no-cache app migrate
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d
for i in $(seq 1 24); do
  C=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5678/login || echo 000)
  echo "wait $i http=$C"
  docker compose -f docker/docker-compose.yml ps --format '{{.Name}} {{.Status}}' | grep app || true
  [ "$C" = "200" ] || [ "$C" = "307" ] || [ "$C" = "308" ] && break
  sleep 20
done
docker compose -f docker/docker-compose.yml ps
curl -s -o /dev/null -w "final:%{http_code}\\n" http://127.0.0.1:5678/login
`;

const c = new Client();
c.on("ready", () =>
  c.sftp((e, sftp) => {
    if (e) throw e;
    (async () => {
      for (const f of sync) {
        await new Promise((res, rej) =>
          sftp.fastPut(path.join(appRoot, f), `${appDir}/${f}`, (err) => (err ? rej(err) : res()))
        );
      }
      c.exec("bash -s", (err, s) => {
        s.on("data", (d) => process.stdout.write(d));
        s.stderr.on("data", (d) => process.stderr.write(d));
        s.on("close", (code) => {
          c.end();
          process.exit(code ?? 0);
        });
        s.end(remote);
      });
    })().catch((x) => {
      console.error(x);
      process.exit(1);
    });
  })
).connect({ host: "31.97.215.18", username: "root", password: pw, readyTimeout: 180000 });