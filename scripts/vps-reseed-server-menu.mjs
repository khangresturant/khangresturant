import { Client } from "ssh2";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const files = [
  "scripts/seed-flame9-postgres-menu.ts",
  "src/lib/local-sqlite/flame9-full-menu-catalog-seed.ts",
  "src/lib/local-sqlite/seed-data.ts",
];

const remote = `set -e
cd ${appDir}
PW=$(grep '^POSTGRES_PASSWORD=' docker/.env | head -1 | cut -d= -f2- | tr -d '\\r')
NET=$(docker inspect flame9-db-1 --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}' | head -1)
SEED_DB="postgresql://postgres:\${PW}@db:5432/postgres"
docker run --rm --network "$NET" \\
  -v "${appDir}:/app" -w /app \\
  -e DIRECT_DATABASE_URL="$SEED_DB" -e DATABASE_URL="$SEED_DB" -e PUBLIC_MENU_SHOP_ID=${shop} \\
  node:22-bookworm-slim bash -lc "test -d node_modules/pg || (apt-get update -qq && apt-get install -y -qq python3 make g++ >/dev/null && npm ci); npx tsx scripts/seed-flame9-postgres-menu.ts '${shop}'"
docker exec flame9-db-1 psql -U postgres -c "SELECT name FROM categories ORDER BY name;"
docker exec flame9-db-1 psql -U postgres -t -c "SELECT COUNT(*) AS products FROM products WHERE COALESCE(is_ingredient,false)=false; SELECT COUNT(*) AS sizes FROM restaurant_menu_sizes; SELECT COUNT(*) AS deals FROM restaurant_deals; SELECT COUNT(*) AS toppings FROM restaurant_modifiers;"
`;

const c = new Client();
c.on("ready", () =>
  c.sftp((err, sftp) => {
    if (err) throw err;
    (async () => {
      for (const f of files) {
        await new Promise((res, rej) =>
          sftp.fastPut(path.join(root, f), `${appDir}/${f}`, (e) => (e ? rej(e) : res()))
        );
        console.log("uploaded", f);
      }
      c.exec("bash -s", (e, s) => {
        s.on("data", (d) => process.stdout.write(d));
        s.stderr.on("data", (d) => process.stderr.write(d));
        s.on("close", (code) => {
          c.end();
          process.exit(code ?? 0);
        });
        s.end(remote);
      });
    })().catch((e) => {
      console.error(e);
      process.exit(1);
    });
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });