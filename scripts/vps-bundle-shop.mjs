import { Client } from "ssh2";
const remote = `docker exec flame9-app-1 sh -c "grep -R -l server-shop /app/.next/static 2>/dev/null | head -5; grep -R -o flame9-shop-local /app/.next/static 2>/dev/null | head -5"`;
const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });