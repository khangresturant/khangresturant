import { Client } from "ssh2";
const c = new Client();
c.on("ready", () =>
  c.exec("cd /home/falconswift-flame9/cafe-flame9 && docker compose -f docker/docker-compose.yml logs --no-color migrate 2>&1 | tail -80", (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });