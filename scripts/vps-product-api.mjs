import { Client } from "ssh2";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `
cd /home/falconswift-flame9/cafe-flame9
ANON=$(grep '^ANON_KEY=' docker/.env | cut -d= -f2-)
echo "=== anon products ==="
curl -s -m 15 "http://127.0.0.1:8100/rest/v1/products?shop_id=eq.${shop}&select=name&limit=3" -H "apikey: $ANON" -H "Authorization: Bearer $ANON"
echo
echo "=== rls ==="
docker exec flame9-db-1 psql -U postgres -c "SELECT relrowsecurity FROM pg_class WHERE relname='products';"
docker exec flame9-db-1 psql -U postgres -c "SELECT polname, polcmd FROM pg_policy WHERE polrelid='public.products'::regclass;"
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