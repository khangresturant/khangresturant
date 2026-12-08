import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const remote = `set -e
cd ${appDir}
docker compose -f docker/docker-compose.yml --env-file docker/.env build app
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate app
docker compose -f docker/docker-compose.yml ps app
`;
const c = new Client();
c.on("ready", () => c.sftp((err, sftp) => {
  if (err) throw err;
  const uploads = ["src/app/layout.tsx", "src/app/login/page.tsx"];
  let i = 0;
  const putNext = (e) => {
    if (e) throw e;
    if (i >= uploads.length) return startBuild();
    const f = uploads[i++];
    sftp.fastPut(path.join(root, f), `${appDir}/${f}`, putNext);
  };
  const startBuild = () => {
    console.log("uploaded", uploads.join(", "));
    c.exec("bash -s", (e2, s) => {
      s.on("data", d => process.stdout.write(d));
      s.stderr.on("data", d => process.stderr.write(d));
      s.on("close", code => { c.end(); process.exit(code ?? 0); });
      s.end(remote);
    });
  };
  putNext();
}));
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 600000 });
