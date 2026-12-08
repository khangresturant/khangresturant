import { Client } from "ssh2";
const remote = `docker ps -a --filter name=flame9 --format "table {{.Names}}\t{{.Status}}"
echo "--- migrate log ---"
docker logs flame9-migrate-1 --tail 30 2>&1 || true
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