import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = fs.readFileSync(path.join(root, ".env.local"), "utf8");
const pick = (k) => env.match(new RegExp(`^${k}=(.+)$`, "m"))?.[1]?.replace(/^["']|["']$/g, "") || "";
const esc = (s) => s.replace(/'/g, "'\\''");

const bash = `set -e
cd /home/falconswift-flame9/cafe-flame9
ENV=docker/.env
sed -i 's/\\r$//' "$ENV"
grep -q '^PUBLIC_MENU_SHOP_ID=' "$ENV" || echo 'PUBLIC_MENU_SHOP_ID=0e83faa2-26f9-4776-886c-f593f0f19dc7' >> "$ENV"
sed -i 's|^PUBLIC_MENU_SHOP_ID=.*|PUBLIC_MENU_SHOP_ID=0e83faa2-26f9-4776-886c-f593f0f19dc7|' "$ENV"
sed -i 's|^NEXT_PUBLIC_SUPABASE_URL=.*|NEXT_PUBLIC_SUPABASE_URL=${esc(pick("NEXT_PUBLIC_SUPABASE_URL"))}|' "$ENV"
sed -i 's|^API_EXTERNAL_URL=.*|API_EXTERNAL_URL=${esc(pick("NEXT_PUBLIC_SUPABASE_URL"))}|' "$ENV"
sed -i 's|^NEXT_PUBLIC_SUPABASE_ANON_KEY=.*|NEXT_PUBLIC_SUPABASE_ANON_KEY=${esc(pick("NEXT_PUBLIC_SUPABASE_ANON_KEY"))}|' "$ENV"
grep -q '^ANON_KEY=' "$ENV" && sed -i 's|^ANON_KEY=.*|ANON_KEY=${esc(pick("NEXT_PUBLIC_SUPABASE_ANON_KEY"))}|' "$ENV" || echo "ANON_KEY=${esc(pick("NEXT_PUBLIC_SUPABASE_ANON_KEY"))}" >> "$ENV"
sed -i 's|^SERVICE_ROLE_KEY=.*|SERVICE_ROLE_KEY=${esc(pick("SUPABASE_SERVICE_ROLE_KEY"))}|' "$ENV"
grep -q '^SUPABASE_SERVICE_ROLE_KEY=' "$ENV" || echo "SUPABASE_SERVICE_ROLE_KEY=${esc(pick("SUPABASE_SERVICE_ROLE_KEY"))}" >> "$ENV"
sed -i "s|^SUPABASE_SERVICE_ROLE_KEY=.*|SUPABASE_SERVICE_ROLE_KEY=${esc(pick("SUPABASE_SERVICE_ROLE_KEY"))}|" "$ENV"
grep -E '^(NEXT_PUBLIC_SUPABASE_URL|PUBLIC_MENU_SHOP_ID)=' "$ENV"
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate app
sleep 25
curl -s -m 20 http://127.0.0.1:5678/api/public/restaurant-menu | head -c 400
echo
curl -s -m 5 -o /dev/null -w "menu:%{http_code}\\n" http://127.0.0.1:5678/public/menu
`;

const c = new Client();
c.on("ready", () => {
  const sftp = (fn) =>
    c.sftp((e, sf) => {
      if (e) throw e;
      sf.fastPut(
        path.join(root, "src/lib/restaurant/public-menu-shop.ts"),
        "/home/falconswift-flame9/cafe-flame9/src/lib/restaurant/public-menu-shop.ts",
        () => fn()
      );
    });
  sftp(() =>
    c.exec(bash, (err, s) => {
      s.on("data", (d) => process.stdout.write(d));
      s.stderr.on("data", (d) => process.stderr.write(d));
      s.on("close", (code) => {
        c.end();
        process.exit(code ?? 0);
      });
    })
  );
});
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 600000 });