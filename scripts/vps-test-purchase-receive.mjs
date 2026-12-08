import { Client } from "ssh2";

const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
ANON=$(grep '^ANON_KEY=' docker/.env | cut -d= -f2-)
PW=$(grep '^POSTGRES_PASSWORD=' docker/.env | cut -d= -f2- | tr -d '\\r')
PROD=$(docker exec flame9-db-1 psql -U postgres -t -A -c "SELECT id FROM products WHERE shop_id='${shop}' AND COALESCE(is_ingredient,false)=true AND lower(name)='chicken' LIMIT 1")
echo "chicken_id:$PROD"
docker exec flame9-db-1 psql -U postgres -t -A -c "SELECT proname FROM pg_proc JOIN pg_namespace n ON n.oid=pg_proc.pronamespace WHERE n.nspname='public' AND proname IN ('atomic_receive_purchase','receive_purchase')"
LOGIN=$(curl -sk -m 20 -X POST "https://flame9.falconswift.online/supabase/auth/v1/token?grant_type=password" \\
  -H "apikey: $ANON" -H "Content-Type: application/json" \\
  -d '{"email":"admin@flame9.pizza","password":"admin123"}')
REFRESH=$(echo "$LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin).get('refresh_token',''))")
ACCESS=$(echo "$LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin).get('access_token',''))")
# Set SSR-style auth cookie for API test
python3 - <<PY
import json, base64, urllib.parse
access = """$ACCESS"""
refresh = """$REFRESH"""
payload = {"access_token": access, "token_type": "bearer", "expires_in": 3600, "expires_at": 9999999999, "refresh_token": refresh, "user": {"id": "8a8ee15d-8fb1-4f28-b07f-fd733ffd2f7d"}}
raw = json.dumps(payload).encode()
enc = base64.urlsafe_b64encode(raw).decode().rstrip("=")
open("/tmp/cookie-snippet.txt","w").write("sb-flame9-auth-token="+urllib.parse.quote(enc))
PY
if [ -z "$PROD" ]; then echo "no chicken product"; exit 1; fi
BODY=$(python3 -c "import json; print(json.dumps({'shop_id':'${shop}','items':[{'product_id':'$PROD','quantity':1000,'purchase_price':500,'is_packing':False}],'total_amount':500,'paid_amount':500,'discount':0,'tax_amount':0,'status':'PAID','payment_mode':'cash'}))")
CODE=$(curl -sk -m 30 -b "sb-flame9-auth-token=\$(python3 -c "import urllib.parse; print(urllib.parse.unquote(open('/tmp/cookie-snippet.txt').read().split('=',1)[1]))")" \\
  -o /tmp/recv2.json -w "%{http_code}" -X POST "https://flame9.falconswift.online/api/purchase/receive" \\
  -H "Content-Type: application/json" \\
  -d "$BODY")
echo "receive_http:$CODE"
head -c 400 /tmp/recv2.json; echo
`;

const c = new Client();
c.on("ready", () =>
  c.exec("bash -s", (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
    s.end(remote);
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });