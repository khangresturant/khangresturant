import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const files = ["docker/Dockerfile", "docker/docker-compose.yml"];

const remote = `set -e
cd ${appDir}
echo "=== rebuild with SUPABASE_UPSTREAM_URL=kong ==="
docker compose -f docker/docker-compose.yml --env-file docker/.env build --no-cache app 2>&1 | tail -8
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d app
sleep 8
ANON=$(grep '^ANON_KEY=' docker/.env | cut -d= -f2- | tr -d '\\r')
shop=0e83faa2-26f9-4776-886c-f593f0f19dc7
LOGIN=$(curl -sk -m 20 -X POST "https://flame9.falconswift.online/supabase/auth/v1/token?grant_type=password" -H "apikey: $ANON" -H "Content-Type: application/json" -d '{"email":"admin@flame9.pizza","password":"admin123"}')
TOK=$(echo "$LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin).get('access_token',''))" 2>/dev/null)
curl -sk -m 20 -o /tmp/p.json -w "prods:%{http_code}\\n" "https://flame9.falconswift.online/supabase/rest/v1/products?shop_id=eq.$shop&select=id&limit=2" -H "apikey: $ANON" -H "Authorization: Bearer $TOK"
head -c 120 /tmp/p.json; echo
curl -sk -m 15 -o /dev/null -w "via_app_supabase:%{http_code}\\n" "https://flame9.falconswift.online/supabase/auth/v1/health" -H "apikey: $ANON"
echo done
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
        console.log("uploaded", f);
      }
      console.log("rebuilding (~3 min)...");
      c.exec(remote, (e2, s) => {
        s.on("data", (d) => process.stdout.write(d));
        s.stderr.on("data", (d) => process.stderr.write(d));
        s.on("close", (code) => {
          c.end();
          process.exit(code ?? 0);
        });
      });
    })().catch((e) => {
      console.error(e);
      process.exit(1);
    });
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 900000 });