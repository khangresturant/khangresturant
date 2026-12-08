import { Client } from "ssh2";
const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
docker compose -f docker/docker-compose.yml --env-file docker/.env down --remove-orphans 2>/dev/null || true
for n in flame9-db-1 flame9-app-1 flame9-kong-1 flame9-auth-1 flame9-rest-1 flame9-migrate-1; do
  docker rm -f "$n" 2>/dev/null || true
done
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d
for i in $(seq 1 18); do
  C=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5678/login || echo 000)
  echo "http=$C"
  [ "$C" = "200" ] || [ "$C" = "307" ] || [ "$C" = "308" ] && break
  sleep 15
done
docker compose -f docker/docker-compose.yml ps
`;
const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => {
      c.end();
      process.exit(code ?? 0);
    });
  })
).connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });