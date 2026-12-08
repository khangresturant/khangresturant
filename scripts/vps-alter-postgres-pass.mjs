import { Client } from "ssh2";

const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
NEWPW=$(grep '^POSTGRES_PASSWORD=' docker/.env | cut -d= -f2- | tr -d '\\r')
docker exec -e NEWPW="$NEWPW" flame9-db-1 bash -lc 'PGPASSWORD="$POSTGRES_PASSWORD" psql -U supabase_admin -h 127.0.0.1 -d postgres -v ON_ERROR_STOP=1 -c "ALTER USER postgres WITH PASSWORD '"'"'"$NEWPW"'"'"';"'
docker exec -e NEWPW="$NEWPW" flame9-db-1 bash -lc 'PGPASSWORD="$NEWPW" psql -U postgres -h 127.0.0.1 -d postgres -t -A -c "select 1"'
echo tcp_ok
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