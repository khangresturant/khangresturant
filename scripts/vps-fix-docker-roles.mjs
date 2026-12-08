import { Client } from "ssh2";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
PW="$(grep -E '^POSTGRES_PASSWORD=' docker/.env | head -1 | cut -d= -f2- | tr -d '\\r')"
for role in authenticator supabase_auth_admin; do
  docker exec flame9-db-1 psql -U postgres -c "ALTER ROLE $role WITH PASSWORD '$PW';" || true
done
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate auth rest
sleep 8
ANON=$(grep '^ANON_KEY=' docker/.env | cut -d= -f2-)
curl -s -m 15 "http://127.0.0.1:8100/rest/v1/products?shop_id=eq.${shop}&select=id,name&limit=2" -H "apikey: $ANON" -H "Authorization: Bearer $ANON"
echo
curl -s -m 30 "http://127.0.0.1:5678/api/public/restaurant-menu?shop=${shop}" | head -c 500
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