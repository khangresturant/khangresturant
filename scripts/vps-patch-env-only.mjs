import { Client } from "ssh2";

const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
ENV=docker/.env
upsert() { k="$1"; v="$2"; grep -q "^$k=" "$ENV" && sed -i "s|^$k=.*|$k=$v|" "$ENV" || echo "$k=$v" >> "$ENV"; }
PW=$(grep '^POSTGRES_PASSWORD=' "$ENV" | cut -d= -f2- | tr -d '\\r')
upsert SITE_URL https://flame9.falconswift.online
upsert API_EXTERNAL_URL https://flame9.falconswift.online/supabase
upsert NEXT_PUBLIC_SUPABASE_URL https://flame9.falconswift.online/supabase
upsert KONG_HTTP_PORT 8100
upsert NEXT_PUBLIC_USE_LOCAL_SQLITE false
upsert NEXT_PUBLIC_USE_MOCK false
upsert PUBLIC_MENU_SHOP_ID ${shop}
upsert NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID ${shop}
DB="postgresql://postgres:\${PW}@db:5432/postgres"
upsert DATABASE_URL "$DB"
upsert DIRECT_DATABASE_URL "$DB"
upsert SUPABASE_DB_URL "$DB"
grep -E '^(NEXT_PUBLIC_SUPABASE_URL|KONG_HTTP_PORT|SITE_URL|DATABASE_URL)=' "$ENV" | sed 's/password=[^@]*/password=***/'
echo env_patched_ok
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