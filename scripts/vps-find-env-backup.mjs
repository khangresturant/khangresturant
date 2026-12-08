import { Client } from "ssh2";

const remote = `ls -la /home/falconswift-flame9/cafe-flame9/docker/ 2>/dev/null
ls -la /home/falconswift-flame9/*.env* 2>/dev/null || true
grep -h '^POSTGRES_PASSWORD=' /home/falconswift-flame9/cafe-flame9/docker/.env /home/falconswift-flame9/cafe-flame9/docker/env.example 2>/dev/null | wc -l
docker exec flame9-db-1 psql -U postgres -d postgres -t -A -c "SELECT current_user, usesuper FROM pg_user WHERE usename=current_user"
docker exec flame9-db-1 env | grep POSTGRES_PASSWORD | head -1 | sed 's/=.*/=***/'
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