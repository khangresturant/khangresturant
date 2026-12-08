import { Client } from "ssh2";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const cmd = `
cd /home/falconswift-flame9/cafe-flame9
ANON=$(grep '^ANON_KEY=' docker/.env | cut -d= -f2-)
echo "=== kong local ==="
curl -s -m 10 "http://127.0.0.1:8100/rest/v1/products?shop_id=eq.${shop}&select=id,name&limit=3" -H "apikey: $ANON" -H "Authorization: Bearer $ANON" | head -c 400; echo
echo "=== nginx supabase ==="
curl -s -m 10 "https://flame9.falconswift.online/supabase/rest/v1/products?shop_id=eq.${shop}&select=id,name&limit=3" -H "apikey: $ANON" -H "Authorization: Bearer $ANON" | head -c 400; echo
echo "=== db direct ==="
docker exec flame9-db-1 psql -U postgres -t -c "SELECT count(*) FROM products WHERE shop_id='${shop}';"
docker exec flame9-app-1 wget -qO- "http://kong:8000/rest/v1/shops?id=eq.${shop}&select=name" --header="apikey: $ANON" --header="Authorization: Bearer $ANON" 2>/dev/null | head -c 200; echo
`;
const c = new Client();
c.on("ready", () =>
  c.exec(cmd, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });