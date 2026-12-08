import { Client } from "ssh2";
const remote = `docker exec flame9-app-1 node -e "const fs=require('fs'); for (const f of ['/app/.next/static/chunks/1459-d75ef57262689c50.js','/app/.next/static/chunks/7771-cb3de9500edcaccc.js']) { const s=fs.readFileSync(f,'utf8'); for (const k of ['flame9-shop-local','server-shop']) { let i=0,n=0; while ((i=s.indexOf(k,i))!==-1 && n<2) { console.log(f.split('/').pop(), k, s.slice(Math.max(0,i-90), i+k.length+90)); i+=k.length; n++; } } }"`;
const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });