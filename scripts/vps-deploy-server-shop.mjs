import { Client } from "ssh2";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const files = [
  "src/lib/supabase/client.ts",
  "src/context/ShopContext.tsx",
  "src/app/dashboard/pos/page.tsx",
  "src/app/api/restaurant/server-shop/route.ts",
];

const remote = `set -e
cd ${appDir}
mkdir -p src/app/api/restaurant/server-shop
docker exec flame9-db-1 psql -U postgres -c "UPDATE shops SET industry_type='restaurant', name='Flame 9' WHERE id='0e83faa2-26f9-4776-886c-f593f0f19dc7'; SELECT id, name, industry_type FROM shops;"
docker compose -f docker/docker-compose.yml --env-file docker/.env build app
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate app
sleep 14
curl -s -m 20 http://127.0.0.1:5678/api/restaurant/server-shop; echo
curl -s -m 30 "http://127.0.0.1:5678/api/public/restaurant-menu" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('shopName'), len(d.get('sections') or []))"
`;

const c = new Client();
c.on("ready", () =>
  c.sftp((err, sftp) => {
    if (err) throw err;
    (async () => {
      await new Promise((res) =>
        sftp.mkdir(`${appDir}/src/app/api/restaurant/server-shop`, () => res())
      );
      for (const f of files) {
        await new Promise((res, rej) =>
          sftp.fastPut(path.join(root, f), `${appDir}/${f}`, (e) => (e ? rej(e) : res()))
        );
        console.log("uploaded", f);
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
    })().catch((e) => {
      console.error(e);
      process.exit(1);
    });
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });