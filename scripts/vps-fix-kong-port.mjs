import { Client } from "ssh2";

const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
grep KONG_HTTP_PORT docker/.env || echo "KONG_HTTP_PORT=8100" >> docker/.env
sed -i 's/^KONG_HTTP_PORT=.*/KONG_HTTP_PORT=8100/' docker/.env
grep API_EXTERNAL_URL NEXT_PUBLIC_SUPABASE_URL SITE_URL docker/.env | head -5
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d kong app
sleep 6
docker compose -f docker/docker-compose.yml ps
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
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 180000 });