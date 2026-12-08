import { Client } from "ssh2";
const bash = `set -e
cd /home/falconswift-flame9/cafe-flame9
sed -i 's/\\r$//' docker/.env
# fix corrupted JWT_EXPIRY line
sed -i 's/^JWT_EXPIRY=.*PUBLIC_MENU.*/JWT_EXPIRY=3600/' docker/.env
grep -q '^JWT_EXPIRY=' docker/.env || echo 'JWT_EXPIRY=3600' >> docker/.env
grep -q '^PUBLIC_MENU_SHOP_ID=' docker/.env || echo 'PUBLIC_MENU_SHOP_ID=0e83faa2-26f9-4776-886c-f593f0f19dc7' >> docker/.env
sed -i 's|^PUBLIC_MENU_SHOP_ID=.*|PUBLIC_MENU_SHOP_ID=0e83faa2-26f9-4776-886c-f593f0f19dc7|' docker/.env
grep -E '^(JWT_EXPIRY|PUBLIC_MENU|NEXT_PUBLIC_SUPABASE_URL)=' docker/.env
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate app auth
sleep 12
curl -s -m 30 'http://127.0.0.1:5678/api/public/restaurant-menu?shop=0e83faa2-26f9-4776-886c-f593f0f19dc7' | head -c 300
echo
`;
const c = new Client();
c.on("ready", () => c.exec(bash, (e, s) => { s.on("data", (d) => process.stdout.write(d)); s.on("close", () => process.exit(0)); }));
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });