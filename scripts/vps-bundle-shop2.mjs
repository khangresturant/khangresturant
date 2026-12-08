import { Client } from "ssh2";
const remote = `docker exec flame9-app-1 node -e "const fs=require('fs'); const s=fs.readFileSync('/app/.next/static/chunks/7771-cb3de9500edcaccc.js','utf8'); const i=s.indexOf('server-shop'); console.log(s.slice(i-700, i+220));"`;
const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });