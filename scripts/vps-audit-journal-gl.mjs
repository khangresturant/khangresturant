import { Client } from "ssh2";

const remote = `set -e
docker exec flame9-db-1 psql -U postgres -c "\\d journal_lines"
docker exec flame9-db-1 psql -U postgres -c "SELECT pg_get_functiondef(oid) FROM pg_proc WHERE proname = 'hx_assert_journal_balanced' LIMIT 1"
docker exec flame9-db-1 psql -U postgres -t -A -c "SELECT tgname FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relname='journal_lines' AND NOT tgisinternal"
`;

const c = new Client();
c.on("ready", () =>
  c.exec("bash -s", (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
    s.end(remote);
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });