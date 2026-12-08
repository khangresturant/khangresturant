import { Client } from "ssh2";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";

const remote = `set -e
cd ${appDir}
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate auth
for i in 1 2 3 4 5 6 7 8 9 10; do
  st=$(docker inspect flame9-auth-1 --format '{{.State.Status}}')
  echo "auth:$st"
  if [ "$st" = "running" ]; then
    sleep 3
    if docker logs flame9-auth-1 --tail 20 2>&1 | grep -q 'version" does not exist'; then
      echo "still migrating badly"
    else
      break
    fi
  fi
  sleep 3
done
docker logs flame9-auth-1 --tail 12 2>&1
ANON=$(grep '^ANON_KEY=' docker/.env | cut -d= -f2-)
echo "=== signup ==="
curl -s -m 20 -X POST "http://127.0.0.1:8100/auth/v1/signup" \\
  -H "apikey: $ANON" -H "Content-Type: application/json" \\
  -d '{"email":"admin@flame9.pizza","password":"admin123"}'
echo
docker exec flame9-db-1 psql -U postgres -c "SELECT id, email FROM auth.users;"
`;

const c = new Client();
c.on("ready", () =>
  c.sftp((err, sftp) => {
    if (err) throw err;
    sftp.fastPut(path.join(root, "docker/docker-compose.yml"), `${appDir}/docker/docker-compose.yml`, (e) => {
      if (e) {
        console.error(e);
        process.exit(1);
      }
      c.exec("bash -s", (err2, s) => {
        s.on("data", (d) => process.stdout.write(d));
        s.stderr.on("data", (d) => process.stderr.write(d));
        s.on("close", (code) => {
          c.end();
          process.exit(code ?? 0);
        });
        s.end(remote);
      });
    });
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });