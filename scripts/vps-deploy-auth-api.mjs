import { Client } from "ssh2";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";
const files = ["src/lib/supabase/server.ts", "src/proxy.ts"];

const remote = `set -e
cd ${appDir}
docker compose -f docker/docker-compose.yml --env-file docker/.env build app
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate app
sleep 14
curl -s -m 10 -o /dev/null -w "app_http:%{http_code}\\n" http://127.0.0.1:5678/login
grep -r "sb-flame9-auth-token" /home/falconswift-flame9/cafe-flame9/.next/server 2>/dev/null | head -1 || echo "grep: check source on next build"
`;

const c = new Client();
c.on("ready", () =>
  c.sftp((err, sftp) => {
    if (err) throw err;
    (async () => {
      for (const f of files) {
        await new Promise((res, rej) =>
          sftp.fastPut(path.join(root, f), `${appDir}/${f}`, (e) => (e ? rej(e) : res()))
        );
        console.log("uploaded", f);
      }
      c.exec("bash -s", (e, s) => {
        s.on("data", (d) => process.stdout.write(d));
        s.stderr.on("data", (d) => process.stderr.write(d));
        s.on("close", (code) => {
          c.end();
          process.exit(code ?? 0);
        });
        s.end(remote);
      });
    })().catch((e) => {
      console.error(e);
      process.exit(1);
    });
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 420000 });