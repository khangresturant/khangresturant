/**
 * VPS: production Next.js (no Docker) — npm install, build, PM2 on port 5678.
 * DEPLOY_USER=root  DEPLOY_PASS=...
 */
import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

const host = process.env.DEPLOY_HOST || "31.97.215.18";
const user = process.env.DEPLOY_USER || "root";
const password = process.env.DEPLOY_PASS;
const siteUser = "falconswift-flame9";
const appDir = `/home/${siteUser}/cafe-flame9`;
const port = process.env.APP_PORT || "5678";

if (!password) {
  console.error("Set DEPLOY_PASS");
  process.exit(1);
}

const uploads = [
  "src/lib/pharma/drap-medicines.ts",
  "src/lib/pharma/drap-master-medicines.empty.json",
  "src/app/login/page.tsx",
  "package.json",
  "package-lock.json",
  "next.config.ts",
];

const remoteScript = `set -e
APP="${appDir}"
SU="${siteUser}"
PORT="${port}"

# Stop Docker stack if present (frees ports / RAM)
cd "$APP" 2>/dev/null && docker compose -f docker/docker-compose.yml down 2>/dev/null || true

# Ensure swap for build
if ! swapon --show | grep -q /swapfile; then
  [ -f /swapfile ] || (fallocate -l 4G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=4096)
  chmod 600 /swapfile
  mkswap /swapfile 2>/dev/null || true
  swapon /swapfile 2>/dev/null || true
fi

# Load keys from docker env if present
DOCKER_ENV="$APP/docker/.env"
if [ -f "$DOCKER_ENV" ]; then
  set -a
  # shellcheck disable=SC1090
  . "$DOCKER_ENV"
  set +a
fi

API_URL="\${NEXT_PUBLIC_SUPABASE_URL:-http://127.0.0.1:8100}"
if curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:8000/rest/v1/" 2>/dev/null | grep -q 200; then
  API_URL="http://31.97.215.18:8000"
fi

cat > "$APP/.env" <<EOF
NODE_ENV=production
HOSTNAME=0.0.0.0
PORT=$PORT
NEXT_PUBLIC_USE_LOCAL_SQLITE=false
NEXT_PUBLIC_USE_MOCK=false
NEXT_PUBLIC_BRAND=flame9
NEXT_PUBLIC_PERMANENT_LICENSE=true
NEXT_PUBLIC_SUPABASE_URL=$API_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=\${ANON_KEY:-eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0}
SUPABASE_SERVICE_ROLE_KEY=\${SERVICE_ROLE_KEY:-eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQVviE6Hm1ZRZFd3LiOJ48}
DATABASE_URL=\${DATABASE_URL:-postgresql://postgres:\${POSTGRES_PASSWORD:-postgres}@127.0.0.1:5432/postgres}
DIRECT_DATABASE_URL=\${DIRECT_DATABASE_URL:-\$DATABASE_URL}
SUPABASE_DB_URL=\${SUPABASE_DB_URL:-\$DATABASE_URL}
EOF
chown $SU:$SU "$APP/.env"
chmod 600 "$APP/.env"

run_as_site() {
  su - "$SU" -c "cd '$APP' && export NVM_DIR=\\"\$HOME/.nvm\\" && [ -s \\"\$NVM_DIR/nvm.sh\\" ] && . \\"\$NVM_DIR/nvm.sh\\"; nvm use 22 2>/dev/null || nvm use 20 2>/dev/null || true; $*"
}

echo "[node] npm install..."
run_as_site "npm ci"

echo "[node] next build (webpack)..."
run_as_site "export NODE_OPTIONS=--max-old-space-size=4096 NEXT_STANDALONE=true && npm run build -- --webpack"

echo "[node] pm2 start..."
run_as_site "command -v pm2 >/dev/null || npm install -g pm2"
run_as_site "pm2 delete flame9-cafe 2>/dev/null || true"
run_as_site "PORT=$PORT HOSTNAME=0.0.0.0 pm2 start npm --name flame9-cafe -- start"
run_as_site "pm2 save"

sleep 3
HTTP=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PORT/" || echo 000)
echo "Local HTTP $PORT => $HTTP"
echo "Public: http://31.97.215.18:$PORT"
echo "DONE"
`;

function sftpPut(sftp, local, remote) {
  return new Promise((resolve, reject) => {
    const dir = path.posix.dirname(remote);
    sftp.mkdir(dir, { mode: 0o755 }, () => {
      const rs = fs.createReadStream(local);
      const ws = sftp.createWriteStream(remote);
      ws.on("close", resolve);
      ws.on("error", reject);
      rs.pipe(ws);
    });
  });
}

const conn = new Client();
conn
  .on("ready", () => {
    conn.sftp(async (err, sftp) => {
      if (err) throw err;
      try {
        for (const rel of uploads) {
          const local = path.join(root, rel);
          if (!fs.existsSync(local)) continue;
          console.log("upload", rel);
          await sftpPut(sftp, local, `${appDir}/${rel}`);
        }
        conn.exec("bash -s", (e, stream) => {
          if (e) throw e;
          stream.on("data", (d) => process.stdout.write(d));
          stream.stderr.on("data", (d) => process.stderr.write(d));
          stream.on("close", (code) => {
            conn.end();
            process.exit(code ?? 0);
          });
          stream.end(remoteScript);
        });
      } catch (e) {
        console.error(e);
        conn.end();
        process.exit(1);
      }
    });
  })
  .on("error", (e) => {
    console.error(e);
    process.exit(1);
  })
  .connect({ host, port: 22, username: user, password, readyTimeout: 120000 });