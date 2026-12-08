import { Client } from "ssh2";
const cmd = `docker exec flame9-db-1 psql -U postgres -c "SELECT COUNT(*) shops FROM public.shops; SELECT COUNT(*) products FROM public.products; SELECT COUNT(*) users FROM auth.users;" 2>&1`;
const c = new Client();
c.on("ready", () => c.exec(cmd, (e, s) => { s.on("data", (d) => process.stdout.write(d)); s.on("close", () => process.exit(0)); }));
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });