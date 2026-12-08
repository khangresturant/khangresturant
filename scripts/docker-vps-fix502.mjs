/**
 * Fix 502: app must listen on 5678; reset DB if POSTGRES_PASSWORD breaks auth URIs.
 */
import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const password = process.env.DEPLOY_PASS;
if (!password) process.exit(1);

const remote = `set -e
cd ${appDir}
sed -i 's/\\r$//' docker/.env
PW_LINE="$(grep -E '^POSTGRES_PASSWORD=' docker/.env | head -1 | cut -d= -f2- | tr -d '\\r')"
# @ in password breaks postgresql://user:pass@host URIs for PostgREST/GoTrue
if printf '%s' "$PW_LINE" | grep -q '@'; then
  echo "[fix] POSTGRES_PASSWORD contains @ — set URL-safe value + reset DB volume"
  if grep -q '^POSTGRES_PASSWORD=' docker/.env; then
    sed -i 's|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=flame9pgDockerSecret2024|' docker/.env
  else
    echo 'POSTGRES_PASSWORD=flame9pgDockerSecret2024' >> docker/.env
  fi
  RESET_VOL=1
else
  RESET_VOL=0
fi
if [ "$RESET_VOL" = 1 ]; then
  docker compose -f docker/docker-compose.yml --env-file docker/.env down
  docker volume rm flame9_flame9_pgdata 2>/dev/null || true
fi
docker compose -f docker/docker-compose.yml --env-file docker/.env build --no-cache app
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --build
echo waiting...
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
  CODE=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5678/login 2>/dev/null || echo 000)
  echo "try $i: $CODE"
  [ "$CODE" = "200" ] || [ "$CODE" = "307" ] || [ "$CODE" = "308" ] && break
  sleep 15
done
docker compose -f docker/docker-compose.yml ps
`;

const files = ["docker/Dockerfile", "docker/docker-compose.yml"];

function put(sftp, local, remote) {
  return new Promise((res, rej) => sftp.fastPut(local, remote, (err) => (err ? rej(err) : res())));
}

const c = new Client();
c.on("ready", () =>
  c.sftp(async (err, sftp) => {
    if (err) throw err;
    for (const f of files) {
      await put(sftp, path.join(appRoot, f), `${appDir}/${f}`);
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
  })
).connect({ host: "31.97.215.18", username: "root", password, readyTimeout: 120000 });