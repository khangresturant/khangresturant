import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const files = [
  "src/lib/supabase/server.ts",
  "src/app/api/public/scan-base-url/route.ts",
  "src/lib/network/lan-host.ts",
  "docker/docker-compose.yml",
];

const remote = `set -e
cd ${appDir}
docker compose -f docker/docker-compose.yml --env-file docker/.env build app
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate app
sleep 12
curl -s -m 45 "http://127.0.0.1:5678/api/public/restaurant-menu?shop=${shop}" | head -c 700
echo
curl -s -m 20 "http://127.0.0.1:5678/api/public/scan-base-url" -H 'Host: flame9.falconswift.online' -H 'X-Forwarded-Proto: https' | head -c 400
echo
`;

const c = new Client();
c.on("ready", () =>
  c.sftp((err, sftp) => {
    if (err) throw err;
    (async () => {
      for (const f of files) {
        await new Promise((res, rej) =>
          sftp.fastPut(path.join(root, f), `${appDir}/${f}`, (e) => (e ? rej(e) : res()))
        );
      }
      c.exec("bash -s", (e, s) => {
        s.on("data", (d) => process.stdout.write(d));
        s.on("close", () => process.exit(0));
        s.end(remote);
      });
    })();
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });