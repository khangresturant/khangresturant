/**
 * Rebuild flame9-app from GitHub checkout at flame9-src (after DEPLOY_GIT_PULL).
 * Uses same SSH creds as run-deploy-with-env.mjs (falconswift-flame9).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "ssh2";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const gitSrc = process.env.DEPLOY_GIT_SRC_DIR || "/home/falconswift-flame9/flame9-src";

function loadDeployEnvVar(key) {
  for (const name of [".env.local", ".env"]) {
    const p = path.join(root, name);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const m = t.match(new RegExp(`^${key}=(.*)$`));
      if (m) {
        let v = m[1].trim();
        if (
          (v.startsWith('"') && v.endsWith('"')) ||
          (v.startsWith("'") && v.endsWith("'"))
        ) {
          v = v.slice(1, -1);
        }
        return v;
      }
    }
  }
  return process.env[key] ?? "";
}

const password = loadDeployEnvVar("DEPLOY_PASS");
const user = loadDeployEnvVar("DEPLOY_USER") || "falconswift-flame9";
const host = loadDeployEnvVar("DEPLOY_HOST") || "31.97.215.18";

if (!password) {
  console.error("Set DEPLOY_PASS in .env.local");
  process.exit(1);
}

const remote = `set -e
export PATH="/usr/local/bin:/usr/sbin:/usr/bin:/bin:$PATH"
APP="${gitSrc}"
cd "$APP"
echo "=== git HEAD ==="
git rev-parse --short HEAD 2>/dev/null || true
DC="docker compose"
if ! docker compose version >/dev/null 2>&1; then DC="docker-compose"; fi
if ! docker info >/dev/null 2>&1; then
  if sudo -n docker info >/dev/null 2>&1; then
    DC="sudo docker compose"
    if ! sudo docker compose version >/dev/null 2>&1; then DC="sudo docker-compose"; fi
  else
    echo "ERROR: docker not available for ${user}. Run as root on VPS:"
    echo "  cd ${gitSrc} && docker compose -f docker/docker-compose.yml --env-file docker/.env build app"
    echo "  cd ${gitSrc} && docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --no-deps --force-recreate app"
    exit 1
  fi
fi
echo "=== Docker build app (Postgres volume untouched) ==="
$DC -f docker/docker-compose.yml --env-file docker/.env build app
$DC -f docker/docker-compose.yml --env-file docker/.env up -d --no-deps --force-recreate app
sleep 8
$DC -f docker/docker-compose.yml ps app 2>/dev/null | head -3 || docker ps --filter name=flame9-app
curl -sk -m 20 -o /dev/null -w "login:%{http_code}\\n" https://flame9.falconswift.online/login
echo OK
`;

const c = new Client();
c.on("ready", () => {
  console.log(`[rebuild] ${user}@${host} → ${gitSrc}`);
  c.exec("bash -s", (err, stream) => {
    if (err) throw err;
    stream.on("data", (d) => process.stdout.write(d));
    stream.stderr.on("data", (d) => process.stderr.write(d));
    stream.on("close", (code) => process.exit(code ?? 0));
    stream.end(remote);
  });
});
c.on("error", (e) => {
  console.error(e.message);
  process.exit(1);
});
c.connect({
  host,
  port: Number(process.env.DEPLOY_PORT || 22),
  username: user,
  password,
  readyTimeout: 900000,
});