import { Client } from "ssh2";

const remote = `docker exec flame9-db-1 psql -U postgres -d postgres -c "SELECT usename, usesuper FROM pg_user ORDER BY usesuper DESC, usename"
for u in supabase_admin postgres; do
  echo "try $u"
  docker exec flame9-db-1 psql -U "$u" -d postgres -t -A -c "select current_user" 2>&1 || true
done
`;

const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });