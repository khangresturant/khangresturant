import { Client } from "ssh2";
const cmd = `
which clpctl 2>/dev/null; which certbot 2>/dev/null
ls -la /etc/nginx/sites-enabled/ 2>/dev/null | head -20
ls -la /etc/letsencrypt/live/ 2>/dev/null
grep -r "flame9.falconswift" /etc/nginx/ 2>/dev/null | head -5
curl -sI http://127.0.0.1:5678/ | head -3
`;
const c = new Client();
c.on("ready", () =>
  c.exec(cmd, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", () => process.exit(0));
  })
).connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 60000 });