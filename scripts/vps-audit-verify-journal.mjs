import { Client } from "ssh2";

const remote = `docker exec flame9-db-1 psql -U postgres -c "SELECT pg_get_functiondef(oid) FROM pg_proc WHERE proname = 'verify_journal_lines_balance' LIMIT 1"`;

const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });