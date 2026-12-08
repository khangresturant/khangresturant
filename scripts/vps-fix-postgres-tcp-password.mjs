import { Client } from "ssh2";

const appDir = "/home/falconswift-flame9/cafe-flame9";
const remote = `set -e
cd ${appDir}
PW=$(grep '^POSTGRES_PASSWORD=' docker/.env | cut -d= -f2- | tr -d '\\r')
docker exec flame9-db-1 bash -lc 'PGPASSWORD="$POSTGRES_PASSWORD" psql -U supabase_admin -h 127.0.0.1 -d postgres -v ON_ERROR_STOP=1' <<EOSQL
ALTER USER postgres WITH PASSWORD '$PW';
EOSQL
echo "postgres tcp password synced"
DC="docker compose -f docker/docker-compose.yml --env-file docker/.env"
$DC run --rm migrate node -e "const pg=require('pg');new pg.Client({connectionString:process.env.DIRECT_DATABASE_URL}).connect().then(c=>c.query('select 1')).then(()=>console.log('migrate_net_ok')).catch(e=>{console.error(e);process.exit(1)})"
$DC run --rm migrate
$DC up -d
sleep 10
$DC ps
curl -sk -m 20 -o /dev/null -w "login:%{http_code}\\n" https://flame9.falconswift.online/login
`;

const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 900000 });