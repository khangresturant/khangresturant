import { Client } from "ssh2";

const cmd = `cd /home/falconswift-flame9/cafe-flame9 && docker compose -f docker/docker-compose.yml logs --no-color --tail=40 app auth rest migrate 2>&1`;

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
).connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });