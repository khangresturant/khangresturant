import { Client } from "ssh2";
const remote = `docker exec flame9-db-1 psql -U postgres -c "SELECT polname, pg_get_expr(polqual, polrelid) AS using_expr FROM pg_policy WHERE polrelid='public.products'::regclass AND polcmd='r';"`;
const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });