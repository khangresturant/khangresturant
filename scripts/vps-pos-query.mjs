import { Client } from "ssh2";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
ANON=$(grep '^ANON_KEY=' docker/.env | cut -d= -f2-)
LOGIN=$(curl -sk -m 20 -X POST "https://flame9.falconswift.online/supabase/auth/v1/token?grant_type=password" -H "apikey: $ANON" -H "Content-Type: application/json" -d '{"email":"admin@flame9.pizza","password":"admin123"}')
TOKEN=$(echo "$LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin).get('access_token',''))")
echo "=== pos select ==="
curl -sk -m 20 -G "https://flame9.falconswift.online/supabase/rest/v1/products" \\
  --data-urlencode "shop_id=eq.${shop}" \\
  --data-urlencode "select=id,name,unit,sale_price_single,purchase_price_single,current_stock,category_id,is_ingredient,kitchen_station_id,not_discounted,show_in_restaurant_pos" \\
  --data-urlencode "limit=1" \\
  -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN" -H "Prefer: count=exact" -D - -o /tmp/body.txt | head -n 20
echo "body:" 
head -c 300 /tmp/body.txt; echo
echo "=== products page embed ==="
curl -sk -m 20 "https://flame9.falconswift.online/supabase/rest/v1/products?shop_id=eq.${shop}&select=id,name,categories(name),brands(name),formulations(name)&limit=1" \\
  -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN"
echo
echo "=== shops for user ==="
curl -sk -m 20 "https://flame9.falconswift.online/supabase/rest/v1/shops?select=id,name,industry_type" \\
  -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN"
echo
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