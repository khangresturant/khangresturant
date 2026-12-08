import { Client } from "ssh2";

const appDir = "/home/falconswift-flame9/cafe-flame9";
const localHash = "7679344";

const remote = `set -e
APP="${appDir}"
echo "=== server files ==="
test -f "$APP/supabase/migrations/20261204_flame9_cafe_panel_hardening.sql" && echo "migration_20261204:yes" || echo "migration_20261204:no"
test -f "$APP/docs/FLAME9_GIT.md" && echo "FLAME9_GIT.md:yes" || echo "FLAME9_GIT.md:no"
test -f "$APP/scripts/vps-apply-flame9-hardening.mjs" && echo "hardening_script:yes" || echo "hardening_script:no"
if [ -f "$APP/.deploy-commit" ]; then cat "$APP/.deploy-commit"; else echo "deploy_commit_file:no"; fi
echo "=== docker app (flame9) ==="
docker compose -f "$APP/docker/docker-compose.yml" ps 2>/dev/null | head -5 || docker ps --filter name=flame9 --format "{{.Names}} {{.Status}}" | head -6
`;

const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => {
      console.error(`\n(local main tip: ${localHash})`);
      process.exit(code ?? 0);
    });
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });