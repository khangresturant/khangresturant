import { Client } from "ssh2";
const cmd = `grep -r "flame9\\|5678\\|8100\\|supabase" /etc/nginx/sites-enabled/ /home/clp/  2>/dev/null | head -40`;
const c = new Client();
c.on("ready", () =>
  c.exec(cmd, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });