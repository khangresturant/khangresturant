import { Client } from "ssh2";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const cmd = `curl -s -m 45 'http://127.0.0.1:5678/api/public/restaurant-menu?shop=${shop}' | head -c 1200; echo`;
const c = new Client();
c.on("ready", () =>
  c.exec(cmd, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });