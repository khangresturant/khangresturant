import { Client } from "ssh2";
const cmd = `docker exec flame9-db-1 psql -U postgres -t -c "SELECT email FROM auth.users LIMIT 10;" 2>&1
docker compose -f /home/falconswift-flame9/cafe-flame9/docker/docker-compose.yml ps auth rest 2>&1 | tail -3
`;
const c = new Client();
c.on("ready", () =>
  c.exec(cmd, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });