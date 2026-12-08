import { Client } from "ssh2";
import fs from "node:fs";

const out = process.argv[2];
const remote = `docker exec flame9-db-1 psql -U postgres -d postgres -t -A -F '|' -c "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='public' ORDER BY 1,2"`;
const c = new Client();
let buf = "";
c.on("ready", () =>
  c.exec(remote, (err, stream) => {
    if (err) {
      console.error(err);
      process.exit(1);
    }
    stream.on("data", (d) => {
      buf += d.toString();
    });
    stream.stderr.on("data", (d) => process.stderr.write(d));
    stream.on("close", (code) => {
      fs.writeFileSync(out, buf);
      process.exit(code ?? 0);
    });
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });
