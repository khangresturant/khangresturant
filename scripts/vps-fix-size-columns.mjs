import { Client } from "ssh2";

const sql = `
ALTER TABLE public.restaurant_menu_sizes ADD COLUMN IF NOT EXISTS crust_options TEXT;
ALTER TABLE public.restaurant_menu_sizes ADD COLUMN IF NOT EXISTS variant_label VARCHAR(50);
NOTIFY pgrst, 'reload schema';
`;

const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `set -e
docker exec -i flame9-db-1 psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
${sql}
SQL
cd /home/falconswift-flame9/cafe-flame9
ANON=$(grep '^ANON_KEY=' docker/.env | cut -d= -f2-)
LOGIN=$(curl -sk -m 20 -X POST "https://flame9.falconswift.online/supabase/auth/v1/token?grant_type=password" \\
  -H "apikey: $ANON" -H "Content-Type: application/json" \\
  -d '{"email":"admin@flame9.pizza","password":"admin123"}')
TOKEN=$(echo "$LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin).get('access_token',''))")
echo "token_len:\${#TOKEN}"
CODE=$(curl -sk -m 25 -o /tmp/sizes.json -w "%{http_code}" \\
  "https://flame9.falconswift.online/supabase/rest/v1/restaurant_menu_sizes?shop_id=eq.${shop}&select=id,product_id,size_name,size_description,price,is_available,crust_options,variant_label,sort_order&order=sort_order.asc&limit=8" \\
  -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN" -H "Prefer: count=exact")
echo "sizes_http:$CODE"
python3 - <<'PY'
import json
raw=open("/tmp/sizes.json").read()
try:
    d=json.loads(raw)
except Exception:
    print(raw[:400])
    raise SystemExit(0)
if isinstance(d, list):
    print("sample_rows", len(d))
    for row in d[:4]:
        print(row.get("size_name"), row.get("price"))
else:
    print(d)
PY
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
