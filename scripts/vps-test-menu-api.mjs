import { Client } from "ssh2";
const cmd = `curl -s -m 8 http://127.0.0.1:5678/api/public/restaurant-menu | head -c 500; echo; curl -s -m 5 -o /dev/null -w api:%{http_code} http://127.0.0.1:5678/api/public/restaurant-menu`;
const c = new Client();
c.on("ready", () => c.exec(cmd, (e, s) => { s.on("data", (d) => process.stdout.write(d)); s.on("close", () => process.exit(0)); }));
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });