import { Client } from "ssh2";

const appDir = "/home/falconswift-flame9/cafe-flame9";
const remote = `set -e
cd ${appDir}
DC="docker compose -f docker/docker-compose.yml --env-file docker/.env"
echo "=== ensure db healthy ==="
$DC up -d db
for i in $(seq 1 40); do
  st=$(docker inspect flame9-db-1 --format '{{.State.Health.Status}}' 2>/dev/null || echo missing)
  echo "db: $st"
  [ "$st" = "healthy" ] && break
  sleep 2
done
[ "$(docker inspect flame9-db-1 --format '{{.State.Health.Status}}')" = "healthy" ] || { echo "DB not healthy"; exit 1; }
echo "=== run migrate (retry) ==="
if ! $DC run --rm migrate; then
  echo "migrate failed — pg ping from migrate network:"
  $DC run --rm migrate node -e "const pg=require('pg');const c=new pg.Client({connectionString:process.env.DIRECT_DATABASE_URL});c.connect().then(()=>c.query('select 1')).then(()=>console.log('ok')).catch(e=>console.error(e)).finally(()=>c.end())" 2>&1 || true
  exit 1
fi
echo "=== start full stack ==="
$DC up -d
sleep 8
$DC ps
echo "=== smoke ==="
curl -sk -m 20 -o /dev/null -w "site:%{http_code}\\n" "https://flame9.falconswift.online/login" || curl -s -m 10 -o /dev/null -w "app:%{http_code}\\n" "http://127.0.0.1:5678/login"
`;

const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 600000 });