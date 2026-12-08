import { Client } from "ssh2";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const local = path.join(appRoot, "scripts/docker-migrate-all.mjs");

const bash = `set -e
cd ${appDir}
docker compose -f docker/docker-compose.yml --env-file docker/.env build migrate
docker compose -f docker/docker-compose.yml --env-file docker/.env run --rm migrate
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d
sleep 25
curl -s -o /dev/null -w "final:%{http_code}\\n" http://127.0.0.1:5678/login
docker compose -f docker/docker-compose.yml ps
`;

const c = new Client();
c.on("ready", () =>
  c.sftp((e, sftp) => {
    if (e) throw e;
    sftp.fastPut(local, `${appDir}/scripts/docker-migrate-all.mjs`, () => {
      c.exec(bash, (err, s) => {
        s.on("data", (d) => process.stdout.write(d));
        s.stderr.on("data", (d) => process.stderr.write(d));
        s.on("close", (code) => {
          c.end();
          process.exit(code ?? 0);
        });
      });
    });
  })
).connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 300000 });