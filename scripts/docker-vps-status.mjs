import { Client } from "ssh2";

const cmd = `set +e
echo "=== curl 5678 ==="
curl -s -o /dev/null -w "127.0.0.1:5678 -> %{http_code}\\n" http://127.0.0.1:5678/login
echo "=== docker ps ==="
cd /home/falconswift-flame9/cafe-flame9 && docker compose -f docker/docker-compose.yml ps 2>&1
echo "=== app logs tail ==="
docker compose -f docker/docker-compose.yml logs --no-color --tail=15 app 2>&1
echo "=== auth/rest ==="
docker compose -f docker/docker-compose.yml logs --no-color --tail=8 auth rest 2>&1
echo "=== port listen ==="
ss -tlnp | grep -E '5678|8100' || netstat -tlnp 2>/dev/null | grep -E '5678|8100'
`;

const c = new Client();
c.on("ready", () =>
  c.exec(cmd, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", () => {
      c.end();
      process.exit(0);
    });
  })
).connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 60000 });