import { Client } from "ssh2";
const remote = `
docker exec flame9-db-1 psql -U postgres -c "SELECT n.nspname, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relname='schema_migrations';"
docker exec flame9-db-1 psql -U postgres -c "\\d public.schema_migrations"
docker logs flame9-auth-1 --tail 8 2>&1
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