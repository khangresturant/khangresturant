import { Client } from "ssh2";
const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
PW=$(grep '^POSTGRES_PASSWORD=' docker/.env | cut -d= -f2- | tr -d '\\r')
docker exec flame9-db-1 psql -U postgres -c "\\du" | grep -E 'authenticator|supabase_auth' || true
docker exec flame9-db-1 psql -U postgres -v pw="$PW" -c "ALTER ROLE authenticator WITH LOGIN PASSWORD :'pw';" 2>&1 || docker exec flame9-db-1 psql -U postgres -c "ALTER ROLE authenticator WITH LOGIN PASSWORD '$PW';"
docker exec flame9-db-1 psql -U postgres -c "ALTER ROLE supabase_auth_admin WITH LOGIN PASSWORD '$PW';"
docker exec -e PGPASSWORD="$PW" flame9-db-1 psql -U authenticator -h localhost -d postgres -c "SELECT 1 as auth_ok;"
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate rest auth kong
sleep 10
docker compose -f docker/docker-compose.yml ps rest auth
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