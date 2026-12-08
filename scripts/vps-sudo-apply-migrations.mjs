/**
 * Deploy user + sudo: apply migrations and optional app rebuild on VPS.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "ssh2";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const gitSrc = "/home/falconswift-flame9/flame9-src";

function load(k) {
  for (const name of [".env.local", ".env"]) {
    const p = path.join(root, name);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.trim().match(new RegExp(`^${k}=(.*)$`));
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    }
  }
  return process.env[k] ?? "";
}

const pass = load("DEPLOY_PASS");
const sudoPass = load("DEPLOY_ROOT_PASS") || pass;
const rebuild = process.argv.includes("--rebuild");

if (!pass) {
  console.error("Set DEPLOY_PASS in .env.local");
  process.exit(1);
}

const remote = `set -e
export SUDO_PASS='${sudoPass.replace(/'/g, "'\\''")}'
cd ${gitSrc}
git fetch origin main
git reset --hard origin/main
echo "=== git $(git rev-parse --short HEAD) ==="
if sudo -n true 2>/dev/null; then
  SUDO="sudo -n"
elif [ -n "$SUDO_PASS" ]; then
  SUDO="sudo -S"
else
  echo "ERROR: need passwordless sudo or DEPLOY_PASS for sudo -S"
  exit 3
fi
run_sudo() {
  if [ "$SUDO" = "sudo -S" ]; then
    printf '%s\\n' "$SUDO_PASS" | sudo -S "$@"
  else
    sudo -n "$@"
  fi
}
run_sudo bash ${gitSrc}/scripts/apply-migrations-root.sh
${
  rebuild
    ? `run_sudo bash ${gitSrc}/scripts/docker-rebuild-app-root.sh`
    : 'echo "=== skip rebuild (pass --rebuild) ==="'
}
echo DONE
`;

const c = new Client();
c.on("ready", () => {
  c.exec(remote, (err, stream) => {
    if (err) {
      console.error(err);
      process.exit(1);
    }
    stream.on("data", (d) => process.stdout.write(d));
    stream.stderr.on("data", (d) => process.stderr.write(d));
    stream.on("close", (code) => process.exit(code ?? 0));
  });
});
c.on("error", (e) => {
  console.error("SSH", e.message);
  process.exit(1);
});
c.connect({
  host: load("DEPLOY_HOST") || "31.97.215.18",
  username: load("DEPLOY_USER") || "falconswift-flame9",
  password: pass,
  readyTimeout: 120000,
});