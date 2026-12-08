import { Client } from "ssh2";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
ANON=$(grep '^ANON_KEY=' docker/.env | cut -d= -f2-)
curl -s -m 20 -X POST "http://127.0.0.1:8100/auth/v1/signup" \\
  -H "apikey: $ANON" -H "Content-Type: application/json" \\
  -d '{"email":"admin@flame9.pizza","password":"admin123"}'
echo
docker exec flame9-db-1 psql -U postgres -c "\\d user_profiles"
UID=$(docker exec flame9-db-1 psql -U postgres -t -A -c "SELECT id FROM auth.users WHERE email='admin@flame9.pizza' LIMIT 1;")
echo "uid=$UID"
docker exec flame9-db-1 psql -U postgres -c "INSERT INTO user_profiles (id, shop_id, role, name) VALUES ('$UID', '${shop}', 'superadmin', 'Flame 9 Admin') ON CONFLICT (id) DO UPDATE SET shop_id=EXCLUDED.shop_id, role=EXCLUDED.role;"
docker exec flame9-db-1 psql -U postgres -c "INSERT INTO user_shops (user_id, shop_id, role) VALUES ('$UID', '${shop}', 'superadmin') ON CONFLICT (user_id, shop_id) DO NOTHING;"
docker exec flame9-db-1 psql -U postgres -c "SELECT email FROM auth.users; SELECT role, shop_id FROM user_profiles;"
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