import { Client } from "ssh2";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
echo "=== jwt prefix ==="
grep '^JWT_SECRET=' docker/.env | cut -c1-24
echo "=== duplicate keys ==="
grep -c '^SERVICE_ROLE_KEY=' docker/.env || true
grep -c '^JWT_SECRET=' docker/.env || true
echo "=== app service key prefix ==="
docker exec flame9-app-1 printenv SUPABASE_SERVICE_ROLE_KEY | cut -c1-40
echo "=== rest jwt prefix ==="
docker exec flame9-rest-1 printenv PGRST_JWT_SECRET | cut -c1-24
SVC=$(docker exec flame9-app-1 printenv SUPABASE_SERVICE_ROLE_KEY)
echo "=== service role via kong ==="
curl -s -m 15 "http://127.0.0.1:8100/rest/v1/products?shop_id=eq.${shop}&select=id,name,show_in_restaurant_pos,is_ingredient&limit=2" -H "apikey: $SVC" -H "Authorization: Bearer $SVC"
echo
echo "=== categories ==="
curl -s -m 15 "http://127.0.0.1:8100/rest/v1/categories?shop_id=eq.${shop}&select=id,name&limit=2" -H "apikey: $SVC" -H "Authorization: Bearer $SVC"
echo
echo "=== modifiers table ==="
curl -s -m 15 "http://127.0.0.1:8100/rest/v1/restaurant_modifiers?shop_id=eq.${shop}&select=id&limit=1" -H "apikey: $SVC" -H "Authorization: Bearer $SVC"
echo
`;
const c = new Client();
c.on("ready", () =>
  c.exec("bash -s", (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", () => process.exit(0));
    s.end(remote);
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });