import { Client } from "ssh2";
const cmd = `cd /home/falconswift-flame9/cafe-flame9 && docker compose -f docker/docker-compose.yml ps && docker logs flame9-kong-1 --tail 15 2>&1 && docker logs flame9-rest-1 --tail 10 2>&1`;
const c = new Client();
c.on("ready", () =>
  c.exec(cmd, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });