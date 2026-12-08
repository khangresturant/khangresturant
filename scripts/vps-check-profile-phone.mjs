import { Client } from "ssh2";

const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
ANON=$(grep '^ANON_KEY=' docker/.env | cut -d= -f2-)
LOGIN=$(curl -sk -m 20 -X POST "https://flame9.falconswift.online/supabase/auth/v1/token?grant_type=password" \\
  -H "apikey: $ANON" -H "Content-Type: application/json" \\
  -d '{"email":"admin@flame9.pizza","password":"admin123"}')
TOKEN=$(echo "$LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin).get('access_token',''))")
echo "token_len:\${#TOKEN}"
CODE=$(curl -sk -m 20 -o /tmp/profiles.json -w "%{http_code}" \\
  "https://flame9.falconswift.online/supabase/rest/v1/user_profiles?shop_id=eq.${shop}&select=id,name,role,phone,permissions&limit=5" \\
  -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN")
echo "profiles_http:$CODE"
python3 -c "import json; d=json.load(open('/tmp/profiles.json')); print('rows', len(d) if isinstance(d, list) else d)"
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
