import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ex = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "docker", "env.example"), "utf8");
const pick = (k) => ex.match(new RegExp(`^${k}=(.+)$`, "m"))?.[1]?.trim() || "";
const jwt = "super-secret-jwt-token-with-at-least-32-characters-long";
const anon = pick("ANON_KEY");
const service =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const esc = (s) => s.replace(/'/g, "'\\''");
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";

const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
ENV=docker/.env
upsert() { grep -q "^\$1=" "$ENV" && sed -i "s|^\$1=.*|\$1=\$2|" "$ENV" || echo "\$1=\$2" >> "$ENV"; }
upsert JWT_SECRET '${esc(jwt)}'
upsert ANON_KEY '${esc(anon)}'
upsert NEXT_PUBLIC_SUPABASE_ANON_KEY '${esc(anon)}'
upsert SERVICE_ROLE_KEY '${esc(service)}'
upsert SUPABASE_SERVICE_ROLE_KEY '${esc(service)}'
docker compose -f docker/docker-compose.yml --env-file "$ENV" up -d --force-recreate app
sleep 12
SVC=$(grep '^SERVICE_ROLE_KEY=' "$ENV" | cut -d= -f2-)
curl -s -m 15 "http://127.0.0.1:8100/rest/v1/products?shop_id=eq.${shop}&select=id,name&limit=1" -H "apikey: $SVC" -H "Authorization: Bearer $SVC"
echo
python3 - <<'PY'
import json,urllib.request
shop="${shop}"
url="http://127.0.0.1:5678/api/public/restaurant-menu?shop="+shop
raw=urllib.request.urlopen(url, timeout=40).read()
data=json.loads(raw)
print("shop", data.get("shopName"), "sections", len(data.get("sections") or []))
if data.get("sections"):
    print("first", data["sections"][0].get("title"), "items", len(data["sections"][0].get("items") or []))
PY
`;

const c = new Client();
c.on("ready", () =>
  c.exec("bash -s", (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
    s.end(remote);
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });