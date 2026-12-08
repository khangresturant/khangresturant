import { Client } from "ssh2";
const cmd = `grep -E '^(JWT_SECRET|ANON_KEY|POSTGRES_PASSWORD|PUBLIC_MENU)' /home/falconswift-flame9/cafe-flame9/docker/.env | sed 's/\\(PASSWORD\\|SECRET\\)=.*/\\1=***hidden***/'`;
const c = new Client();
c.on("ready", () =>
  c.exec(cmd, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });