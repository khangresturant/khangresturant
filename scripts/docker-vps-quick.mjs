/** Root SSH: sync fixes + rebuild app only + fix DB roles + curl 5678 */
import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const password = process.env.DEPLOY_PASS;
if (!password) process.exit(1);

const syncFiles = [
  "docker/Dockerfile",
  "docker/docker-compose.yml",
  "scripts/docker-migrate-all.mjs",
];

const remote = `set -e
cd ${appDir}
sed -i 's/\\r$//' docker/.env 2>/dev/null || true
PW="$(grep -E '^POSTGRES_PASSWORD=' docker/.env | head -1 | cut -d= -f2- | tr -d '\\r')"
docker exec flame9-db-1 psql -U postgres -v ON_ERROR_STOP=1 -c "ALTER ROLE authenticator WITH PASSWORD '$PW';" || true
docker exec flame9-db-1 psql -U postgres -v ON_ERROR_STOP=1 -c "ALTER ROLE supabase_auth_admin WITH PASSWORD '$PW';" || true
docker compose -f docker/docker-compose.yml --env-file docker/.env build --no-cache app
docker compose -f docker/docker-compose.yml --env-file docker/.env run --rm migrate || true
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate auth rest app
sleep 8
curl -s -o /dev/null -w "login:%{http_code}\\n" http://127.0.0.1:5678/login || echo curl_fail
docker compose -f docker/docker-compose.yml ps
`;

function put(sftp, local, remote) {
  return new Promise((res, rej) => {
    sftp.fastPut(local, remote, (err) => (err ? rej(err) : res()));
  });
}

const c = new Client();
c.on("ready", () =>
  c.sftp(async (err, sftp) => {
    if (err) throw err;
    for (const f of syncFiles) {
      const l = path.join(appRoot, f);
      await put(sftp, l, `${appDir}/${f}`);
      console.log("[sync]", f);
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
)
  .on("error", (e) => {
    console.error(e);
    process.exit(1);
  })
  .connect({ host: "31.97.215.18", username: "root", password, readyTimeout: 120000 });