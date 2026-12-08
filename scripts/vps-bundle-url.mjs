import { Client } from "ssh2";
const remote = `docker exec flame9-app-1 node -e "const fs=require('fs'),path=require('path'); const dir='/app/.next/static/chunks'; for (const f of fs.readdirSync(dir)) { const s=fs.readFileSync(path.join(dir,f),'utf8'); if (s.includes('theaccounts.cloud')||s.includes('falconswift.online/supabase')||s.includes('USE_LOCAL_SQLITE')) { const keys=['theaccounts.cloud','falconswift.online/supabase','localhost:8000']; for (const k of keys){ const i=s.indexOf(k); if(i>=0) console.log(f, s.slice(Math.max(0,i-40), i+k.length+20)); } } }"`;
const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });