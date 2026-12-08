import { Client } from "ssh2";
const shopId = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const appDir = "/home/falconswift-flame9/cafe-flame9";
const remote = `set -e
cd ${appDir}
ENV=docker/.env
POSTGRES_PW=$(grep '^POSTGRES_PASSWORD=' "$ENV" | head -1 | cut -d= -f2- | tr -d '\\r')
SEED_DB="postgresql://postgres:\${POSTGRES_PW}@db:5432/postgres"
docker compose -f docker/docker-compose.yml --env-file "$ENV" up -d db auth rest kong

NET=$(docker inspect flame9-db-1 --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}' | head -1)
docker run --rm --network "$NET" \\
  -v "${appDir}:/app" -w /app \\
  -e DIRECT_DATABASE_URL="$SEED_DB" -e DATABASE_URL="$SEED_DB" -e PUBLIC_MENU_SHOP_ID=${shopId} \\
  node:22-bookworm-slim bash -lc "test -d node_modules || (apt-get update -qq && apt-get install -y -qq python3 make g++ >/dev/null && npm ci); npx tsx scripts/seed-flame9-postgres-menu.ts '${shopId}'"

docker compose -f docker/docker-compose.yml --env-file "$ENV" build app
docker compose -f docker/docker-compose.yml --env-file "$ENV" up -d --force-recreate app
sleep 18

docker exec flame9-db-1 psql -U postgres -t -c "SELECT count(*) shops FROM shops; SELECT count(*) from products;"
curl -s -m 20 "http://127.0.0.1:5678/api/public/scan-base-url" -H 'Host: flame9.falconswift.online' -H 'X-Forwarded-Proto: https' | head -c 500; echo
curl -s -m 45 "http://127.0.0.1:5678/api/public/restaurant-menu?shop=${shopId}" | head -c 300; echo
docker inspect flame9-app-1 --format '{{range .Config.Env}}{{println .}}{{end}}' | grep -E 'SUPABASE_URL=|DATABASE_URL='
`;
const c = new Client();
c.on("ready", () =>
  c.exec("bash -s", (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => {
      c.end();
      process.exit(code ?? 0);
    });
    s.end(remote);
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });