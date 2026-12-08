import { Client } from "ssh2";

const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
echo "[1/3] docker build app (2-4 min)..."
docker compose -f docker/docker-compose.yml --env-file docker/.env build app 2>&1 | tail -5
echo "[2/3] recreate app kong auth rest..."
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate auth rest kong app
sleep 12
echo "[3/3] verify"
docker exec flame9-app-1 printenv NEXT_PUBLIC_SUPABASE_URL
curl -sk -m 15 -o /dev/null -w "login:%{http_code}\\n" https://flame9.falconswift.online/login
echo done
`;

const c = new Client();
c.on("ready", () => {
  console.log("VPS rebuild started — wait ~3 min...");
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
  });
});
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 900000 });