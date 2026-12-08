import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";

const remote = `set -e
cd ${appDir}
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate rest auth kong
sleep 12
ANON=$(grep '^ANON_KEY=' docker/.env | cut -d= -f2-)
curl -s -m 15 "http://127.0.0.1:8100/rest/v1/products?shop_id=eq.${shop}&select=id,name&limit=2" -H "apikey: $ANON" -H "Authorization: Bearer $ANON"
echo
curl -s -m 40 "http://127.0.0.1:5678/api/public/restaurant-menu?shop=${shop}" | head -c 600
echo
`;

const c = new Client();
c.on("ready", () =>
  c.sftp((err, sftp) => {
    if (err) throw err;
    sftp.fastPut(
      path.join(root, "docker/docker-compose.yml"),
      `${appDir}/docker/docker-compose.yml`,
      () => {
        c.exec("bash -s", (e, s) => {
          s.on("data", (d) => process.stdout.write(d));
          s.on("close", () => process.exit(0));
          s.end(remote);
        });
      }
    );
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });