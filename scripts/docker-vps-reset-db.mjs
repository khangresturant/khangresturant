import { Client } from "ssh2";

const password = process.env.DEPLOY_PASS;
const appDir = "/home/falconswift-flame9/cafe-flame9";
const cmd = `set -e
cd ${appDir}
docker compose -f docker/docker-compose.yml --env-file docker/.env down
docker volume rm flame9_flame9_pgdata 2>/dev/null || true
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --build
echo waiting migrate...
sleep 120
curl -s -o /dev/null -w "app:%{http_code}\\n" http://127.0.0.1:5678/login || true
docker compose -f docker/docker-compose.yml ps
`;

const c = new Client();
c.on("ready", () =>
  c.exec(cmd, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (x) => {
      c.end();
      process.exit(x ?? 0);
    });
  })
)
  .on("error", (e) => {
    console.error(e);
    process.exit(1);
  })
  .connect({ host: "31.97.215.18", username: "root", password, readyTimeout: 120000 });