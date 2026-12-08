import { Client } from "ssh2";

const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
ANON=$(grep '^ANON_KEY=' docker/.env | cut -d= -f2- | tr -d '\\r')
JWT=$(grep '^JWT_SECRET=' docker/.env | cut -d= -f2- | tr -d '\\r')
echo "=== services ==="
docker ps --filter name=flame9 --format "{{.Names}} {{.Status}}" | head -8
echo "=== broken env? ==="
grep -E '^JWT_EXPIRY=' docker/.env | cat -A
echo "=== auth log ==="
docker logs flame9-auth-1 --tail 8 2>&1
echo "=== login API ==="
LOGIN=$(curl -sk -m 25 -X POST "https://flame9.falconswift.online/supabase/auth/v1/token?grant_type=password" \\
  -H "apikey: $ANON" -H "Content-Type: application/json" \\
  -d '{"email":"admin@flame9.pizza","password":"admin123"}')
CODE=$(echo "$LOGIN" | head -c 1)
echo "login_json_start:${LOGIN:0:120}"
echo "$LOGIN" | python3 -c "import sys,json; d=json.load(sys.stdin); print('access', bool(d.get('access_token')),'err', d.get('error_description') or d.get('msg'))" 2>/dev/null || echo login_parse_fail
ACCESS=$(echo "$LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin).get('access_token',''))" 2>/dev/null)
echo "=== products (authed) ==="
curl -sk -m 20 -o /tmp/prods.json -w "products_http:%{http_code}\\n" \\
  "https://flame9.falconswift.online/supabase/rest/v1/products?shop_id=eq.${shop}&select=id,name&limit=3" \\
  -H "apikey: $ANON" -H "Authorization: Bearer $ACCESS"
head -c 250 /tmp/prods.json; echo
echo "=== dashboard HTML ==="
curl -sk -m 20 -o /tmp/dash.html -w "dashboard:%{http_code}\\n" "https://flame9.falconswift.online/dashboard"
head -c 200 /tmp/dash.html; echo
echo "=== nginx supabase proxy test ==="
curl -sk -m 10 -o /dev/null -w "supabase_health:%{http_code}\\n" "https://flame9.falconswift.online/supabase/auth/v1/health" -H "apikey: $ANON"
echo "=== app baked url ==="
docker exec flame9-app-1 printenv NEXT_PUBLIC_SUPABASE_URL 2>/dev/null || true
echo jwt_len:${#JWT}
`;

const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 180000 });