import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = "/home/falconswift-flame9/cafe-flame9";

function loadDeployPass() {
  for (const name of [".env.local", ".env"]) {
    const p = path.join(root, name);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.trim().match(/^DEPLOY_PASS=(.*)$/);
      if (!m) continue;
      let v = m[1].trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      return v;
    }
  }
  return process.env.DEPLOY_PASS ?? "";
}

const password = loadDeployPass();
const remote = `set -e
cd ${appDir}
echo "=== docker/.env ==="
grep -E '^(NEXT_PUBLIC_USE_LOCAL_SQLITE|NEXT_PUBLIC_USE_MOCK|DATABASE_URL|NEXT_PUBLIC_SUPABASE_URL|SUPABASE_INTERNAL_URL|API_EXTERNAL_URL)=' docker/.env 2>/dev/null | sed 's/postgres:.*@/postgres:***@/'
echo ""
echo "=== Running app container ==="
docker exec flame9-app-1 sh -c 'printenv | grep -E "^(NEXT_PUBLIC_USE_LOCAL_SQLITE|NEXT_PUBLIC_USE_MOCK|DATABASE_URL|NEXT_PUBLIC_SUPABASE_URL|SUPABASE_INTERNAL_URL)=" | sort'
`;

const conn = new Client();
conn
  .on("ready", () => {
    conn.exec("bash -s", (err, stream) => {
      if (err) throw err;
      stream.on("data", (d) => process.stdout.write(d));
      stream.stderr.on("data", (d) => process.stderr.write(d));
      stream.on("close", (code) => process.exit(code || 0));
      stream.end(remote);
    });
  })
  .on("error", (e) => {
    console.error(e);
    process.exit(1);
  })
  .connect({
    host: "31.97.215.18",
    username: "falconswift-flame9",
    password,
    readyTimeout: 120000,
  });