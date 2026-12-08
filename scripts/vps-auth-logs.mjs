import { Client } from "ssh2";
const c = new Client();
c.on("ready", () =>
  c.exec("docker logs flame9-auth-1 --tail 25 2>&1", (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });