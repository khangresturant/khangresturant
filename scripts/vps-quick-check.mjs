import { Client } from "ssh2";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `
curl -s -m 40 "http://127.0.0.1:5678/api/public/restaurant-menu?shop=${shop}" | head -c 400
echo
docker inspect flame9-app-1 --format '{{range .Config.Env}}{{println .}}{{end}}' | grep -E 'SUPABASE|DATABASE_URL' | grep -v DB_URL | head -6
`;
const c = new Client();
c.on("ready", () =>
  c.exec("bash -s", (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
    s.end(remote);
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });