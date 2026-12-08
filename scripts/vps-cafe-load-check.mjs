import { Client } from "ssh2";

const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
echo "=== docker ==="
docker compose -f docker/docker-compose.yml ps 2>/dev/null | head -8
echo "=== counts ==="
docker exec flame9-db-1 psql -U postgres -t -A -c "SELECT count(*) FROM shops"
docker exec flame9-db-1 psql -U postgres -t -A -c "SELECT count(*) FROM products WHERE shop_id='${shop}'"
docker exec flame9-db-1 psql -U postgres -t -A -c "SELECT count(*) FROM products WHERE shop_id='${shop}' AND COALESCE(show_in_restaurant_pos,true)"
docker exec flame9-db-1 psql -U postgres -t -A -c "SELECT email FROM auth.users LIMIT 3" 2>/dev/null || echo auth_users:fail
echo "=== app log (errors) ==="
docker logs flame9-app-1 --tail 40 2>&1 | tail -25
echo "=== APIs ==="
curl -sk -m 15 -o /tmp/m.json -w "menu:%{http_code}\\n" "https://flame9.falconswift.online/api/public/restaurant-menu?shop=${shop}"
head -c 300 /tmp/m.json 2>/dev/null; echo
curl -sk -m 15 -o /tmp/l.json -w "login_page:%{http_code}\\n" "https://flame9.falconswift.online/login"
curl -s -m 10 -o /dev/null -w "kong_rest:%{http_code}\\n" "http://127.0.0.1:8100/rest/v1/shops?select=id&limit=1" -H "apikey: $(grep '^ANON_KEY=' docker/.env|cut -d= -f2-)" 2>/dev/null || echo kong_fail
echo "=== app env (db url host) ==="
docker exec flame9-app-1 printenv | grep -E 'SUPABASE|DATABASE|SQLITE|MOCK|BRAND' | sed 's/=.*KEY.*/=***KEY***/' | head -12
`;

const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });