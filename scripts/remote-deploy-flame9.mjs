/**
 * Server deploy: only app source (no node_modules, no Electron).
 * Shows upload % progress.
 */
import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

const host = process.env.DEPLOY_HOST || "31.97.215.18";
const user = process.env.DEPLOY_USER || "falconswift-flame9";
const password = process.env.DEPLOY_PASS;
const appDir = process.env.DEPLOY_APP_DIR || "/home/falconswift-flame9/cafe-flame9";
const remoteTar = "/home/falconswift-flame9/cafe-flame9-deploy.tgz";
const skipDocker = process.env.SKIP_DOCKER === "1";
const skipUpload =
  process.env.SKIP_UPLOAD === "1" || process.env.DEPLOY_SKIP_UPLOAD === "1";
const gitPullOnly =
  process.env.DEPLOY_GIT_PULL === "1" || process.env.DEPLOY_EXTRACT_GIT === "1";
/** Default: upload code + env only — no Docker build (fast). Set DEPLOY_DOCKER_BUILD=1 to rebuild image. */
const simpleDeploy =
  process.env.DEPLOY_SIMPLE !== "0" && process.env.DEPLOY_DOCKER_BUILD !== "1";
const dockerBuild = process.env.DEPLOY_DOCKER_BUILD === "1";
/** App-only compose when Docker build runs — never wipe Postgres volume. */
const appOnlyDeploy =
  process.env.DEPLOY_APP_ONLY !== "0" && process.env.DEPLOY_FULL_STACK !== "1";
const githubUser = (process.env.DEPLOY_GITHUB_USER || "").trim();
const githubToken = (process.env.DEPLOY_GITHUB_TOKEN || "").trim();
function buildGitCloneUrl() {
  const repo = "github.com/ahmad17676/flame9.git";
  if (githubUser && githubToken) {
    return `https://${encodeURIComponent(githubUser)}:${encodeURIComponent(githubToken)}@${repo}`;
  }
  if (githubToken) {
    return `https://x-access-token:${encodeURIComponent(githubToken)}@${repo}`;
  }
  return `https://${repo}`;
}
const gitUrlB64 = Buffer.from(buildGitCloneUrl(), "utf8").toString("base64");
const gitSrcDir =
  process.env.DEPLOY_GIT_SRC_DIR ||
  "/home/falconswift-flame9/flame9-src";

if (!password) {
  console.error("Set DEPLOY_PASS (e.g. in .env.local — falconswift-flame9 SSH, not SMTP_PASS)");
  process.exit(1);
}

console.log(`[deploy] Connect ${user}@${host}:22 → ${appDir}`);

const localTar = path.join(root, ".deploy", "cafe-flame9-deploy.tgz");

/** Cafe / restaurant source only — nothing heavy or desktop-only. */
const TAR_EXCLUDES = [
  "node_modules",
  ".next",
  "dist-electron",
  "electron",
  "data",
  ".git",
  ".deploy",
  "backup_src",
  "public/receipts",
  "agent-tools",
  ".cursor",
  "*.sqlite",
  ".env",
  ".env.local",
  ".env.*.local",
  "drap_official_medicines_2026.csv",
  "drap_official_medicines_2026.json",
  "scripts/remote-deploy-flame9.mjs",
  "src/app/supabase",
];

function buildArchive() {
  fs.mkdirSync(path.dirname(localTar), { recursive: true });
  if (fs.existsSync(localTar)) fs.unlinkSync(localTar);
  if (process.platform === "win32") {
    const supa = path.join(root, "src", "app", "supabase");
    if (fs.existsSync(supa)) {
      spawnSync("attrib", ["-R", `${supa}\\*.*`, "/S", "/D"], { shell: true, stdio: "ignore" });
    }
  }

  const excludes = TAR_EXCLUDES.map((e) => `--exclude=./${e}`);
  console.log("[deploy] Packing source only (no node_modules, no Electron)...");
  const r = spawnSync(
    "tar",
    ["--format=ustar", "-czf", localTar, ...excludes, "-C", root, "."],
    { stdio: "inherit" }
  );
  if (r.status !== 0) process.exit(r.status ?? 1);
  const bytes = fs.statSync(localTar).size;
  const mb = (bytes / 1024 / 1024).toFixed(1);
  console.log(`[deploy] Archive ready: ${mb} MB`);
  return bytes;
}

function formatMb(n) {
  return (n / 1024 / 1024).toFixed(1);
}

function uploadWithProgress(sftp, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    const total = fs.statSync(localPath).size;
    let lastPrinted = -1;
    const printPct = (sent) => {
      const pct = total ? Math.min(100, Math.floor((sent / total) * 100)) : 100;
      if (pct !== lastPrinted) {
        lastPrinted = pct;
        const bar =
          "=".repeat(Math.floor(pct / 5)).padEnd(20, " ") +
          (pct < 100 ? ">" : "");
        process.stderr.write(
          `\r[upload] ${String(pct).padStart(3)}% [${bar}] ${formatMb(sent)} / ${formatMb(total)} MB`
        );
      }
    };
    sftp.fastPut(
      localPath,
      remotePath,
      {
        concurrency: 4,
        chunkSize: 64 * 1024,
        step: (transferred) => printPct(transferred),
      },
      (err) => {
        if (err) return reject(err);
        process.stderr.write(
          `\r[upload] 100% [${"=".repeat(20)}] ${formatMb(total)} / ${formatMb(total)} MB\n`
        );
        resolve();
      }
    );
  });
}

const remoteScript = `set -e
export PATH="/usr/local/bin:/usr/sbin:/usr/bin:/bin:$PATH"
LEGACY_APP="${appDir}"
GIT_SRC="${gitSrcDir}"
APP="$LEGACY_APP"
TAR="${remoteTar}"
DOCKER_BIN="docker"
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  :
elif command -v sg >/dev/null 2>&1 && id -nG 2>/dev/null | tr ' ' '\\n' | grep -qx docker; then
  DOCKER_BIN="sg docker -c docker"
elif command -v sudo >/dev/null 2>&1 && sudo -n docker info >/dev/null 2>&1; then
  DOCKER_BIN="sudo docker"
fi
if [ "$DOCKER_BIN" = "docker" ]; then
  DC="docker compose"
  if ! docker compose version >/dev/null 2>&1; then DC="docker-compose"; fi
elif [ "$DOCKER_BIN" = "sudo docker" ]; then
  DC="sudo docker compose"
  if ! sudo docker compose version >/dev/null 2>&1; then DC="sudo docker-compose"; fi
else
  DC="sg docker -c \\"docker compose\\""
fi

GIT_URL_B64="${gitUrlB64}"
GIT_URL=$(printf '%s' "$GIT_URL_B64" | base64 -d 2>/dev/null || echo "https://github.com/ahmad17676/flame9.git")

if [ -f "$LEGACY_APP/docker/.env" ]; then
  cp -a "$LEGACY_APP/docker/.env" /tmp/flame9-docker-env.bak
elif [ -f "$GIT_SRC/docker/.env" ]; then
  cp -a "$GIT_SRC/docker/.env" /tmp/flame9-docker-env.bak
fi

wipe_app_dir() {
  if [ -d "$APP" ] && ! rm -rf "$APP" 2>/dev/null; then
    echo "=== root-owned files in $APP — using sudo/rm as root ==="
    if [ "$(id -u)" = "0" ]; then
      rm -rf "$APP"
    elif command -v sudo >/dev/null 2>&1; then
      if ! sudo -n rm -rf "$APP" 2>/dev/null; then
        echo "=== sudo rm unavailable — will extract tarball over $APP (no full wipe) ==="
        EXTRACT_IN_PLACE=1
        mkdir -p "$APP"
        chmod u+rwx "$APP" 2>/dev/null || true
        return 0
      fi
    else
      echo "=== Permission denied on rm -rf $APP — extract over existing tree ==="
      EXTRACT_IN_PLACE=1
      mkdir -p "$APP"
      chmod u+rwx "$APP" 2>/dev/null || true
      return 0
    fi
  fi
  mkdir -p "$APP"
  chmod u+rwx "$APP"
}

if [ "${gitPullOnly ? "1" : "0"}" = "1" ]; then
  echo "=== GitHub main → $GIT_SRC (no tarball) ==="
  if [ -d "$GIT_SRC/.git" ]; then
    cd "$GIT_SRC"
    git remote set-url origin "$GIT_URL"
    git fetch origin main --depth 1
    git reset --hard FETCH_HEAD
    git clean -fd -e docker/.env
  else
    rm -rf "$GIT_SRC"
    if ! git clone --depth 1 -b main "$GIT_URL" "$GIT_SRC"; then
      echo "ERROR: git clone failed — set DEPLOY_GITHUB_TOKEN in .env.local or make repo public."
      exit 1
    fi
  fi
  APP="$GIT_SRC"
else
  EXTRACT_IN_PLACE=0
  wipe_app_dir
  echo "=== Extract tarball into $APP ==="
  if ! tar --no-same-owner --no-same-permissions --overwrite -xzf "$TAR" -C "$APP" 2>/dev/null; then
    if ! tar -xzf "$TAR" -C "$APP" --no-same-owner --overwrite 2>/dev/null; then
      echo "ERROR: tarball corrupt or missing at $TAR — run deploy without --extract-only."
      exit 1
    fi
  fi
  rm -f "$TAR"
  if [ "$EXTRACT_IN_PLACE" = "1" ]; then
    echo "=== Partial extract OK (some root-owned files may be unchanged — rebuild still runs) ==="
  fi
fi
cd "$APP"
mkdir -p docker
if [ -f /tmp/flame9-docker-env.bak ]; then
  cp -a /tmp/flame9-docker-env.bak docker/.env
  rm -f /tmp/flame9-docker-env.bak
elif [ ! -f docker/.env ]; then
  cp docker/env.example docker/.env
  sed -i 's|API_EXTERNAL_URL=.*|API_EXTERNAL_URL=https://flame9.falconswift.online/supabase|' docker/.env 2>/dev/null || true
  sed -i 's|NEXT_PUBLIC_SUPABASE_URL=.*|NEXT_PUBLIC_SUPABASE_URL=https://flame9.falconswift.online/supabase|' docker/.env 2>/dev/null || true
  sed -i 's|^KONG_HTTP_PORT=.*|KONG_HTTP_PORT=8100|' docker/.env 2>/dev/null || true
  sed -i 's|SITE_URL=.*|SITE_URL=https://flame9.falconswift.online|' docker/.env 2>/dev/null || true
fi
ENV=docker/.env
sed -i 's/\\r$//' "$ENV" 2>/dev/null || true
upsert_env() {
  local key="$1" val="$2"
  if grep -q "^$key=" "$ENV" 2>/dev/null; then
    sed -i "s|^$key=.*|$key=$val|" "$ENV"
  else
    echo "$key=$val" >> "$ENV"
  fi
}
SUPA_PUBLIC="https://flame9.falconswift.online/supabase"
POSTGRES_PW=$(grep '^POSTGRES_PASSWORD=' "$ENV" | head -1 | cut -d= -f2- | tr -d '\\r')
if [ -z "$POSTGRES_PW" ]; then POSTGRES_PW='your-super-secret-postgres-password-min-16-chars'; fi
LOCAL_DB="postgresql://postgres:$POSTGRES_PW@db:5432/postgres"
upsert_env NEXT_PUBLIC_SUPABASE_URL "$SUPA_PUBLIC"
upsert_env API_EXTERNAL_URL "$SUPA_PUBLIC"
upsert_env NEXT_PUBLIC_USE_LOCAL_SQLITE false
upsert_env NEXT_PUBLIC_USE_MOCK false
upsert_env NEXT_PUBLIC_BRAND flame9
upsert_env PUBLIC_MENU_SHOP_ID 0e83faa2-26f9-4776-886c-f593f0f19dc7
upsert_env NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID 0e83faa2-26f9-4776-886c-f593f0f19dc7
upsert_env SITE_URL https://flame9.falconswift.online
upsert_env KONG_HTTP_PORT 8100
upsert_env DATABASE_URL "$LOCAL_DB"
upsert_env DIRECT_DATABASE_URL "$LOCAL_DB"
upsert_env SUPABASE_DB_URL "$LOCAL_DB"
if grep -q '^ANON_KEY=' "$ENV"; then
  AK=$(grep '^ANON_KEY=' "$ENV" | head -1 | cut -d= -f2-)
  upsert_env NEXT_PUBLIC_SUPABASE_ANON_KEY "$AK"
fi
if grep -q '^SERVICE_ROLE_KEY=' "$ENV"; then
  SK=$(grep '^SERVICE_ROLE_KEY=' "$ENV" | head -1 | cut -d= -f2-)
  upsert_env SUPABASE_SERVICE_ROLE_KEY "$SK"
fi
if [ "$(id -u)" = "0" ]; then
  chown -R falconswift-flame9:falconswift-flame9 "$APP" || true
  echo "=== Ownership set to falconswift-flame9 ==="
fi
echo "=== DB mode env ==="
grep -E '^(NEXT_PUBLIC_USE_LOCAL_SQLITE|NEXT_PUBLIC_USE_MOCK|NEXT_PUBLIC_SUPABASE_URL|DATABASE_URL)=' "$ENV" | sed 's/postgres:.*@/postgres:***@/'
if [ "${skipDocker ? "1" : "0"}" = "1" ]; then
  echo "SKIP_DOCKER=1 — code extracted only."
  exit 0
fi
if ! command -v docker >/dev/null 2>&1; then
  echo "=== Code ready in $APP (Docker not installed) ==="
  exit 0
fi
if ! docker info >/dev/null 2>&1 && ! sudo -n docker info >/dev/null 2>&1; then
  echo "=== Code ready in $APP (Docker not usable from this SSH user) ==="
  echo "Ask host: usermod -aG docker falconswift-flame9 OR run docker build as root once."
  echo "Postgres/app may still be running. Latest source is on disk at $APP"
  exit 0
fi

if [ "${simpleDeploy ? "1" : "0"}" = "1" ]; then
  echo "=== Simple deploy: code + env (no Docker build) ==="
  if docker ps --format '{{.Names}}' | grep -q '^flame9-app-1$'; then
    $DC -f docker/docker-compose.yml --env-file docker/.env up -d --no-deps app 2>/dev/null || true
    echo "Existing flame9-app-1 left running (rebuild later: DEPLOY_DOCKER_BUILD=1)."
  else
    echo "No app container — start stack once as root or: DEPLOY_DOCKER_BUILD=1"
  fi
  $DC -f docker/docker-compose.yml ps 2>/dev/null || docker ps --filter name=flame9
  echo "OK — source at $APP | site https://flame9.falconswift.online"
  exit 0
fi

VOL="flame9_flame9_pgdata"
set +e
if [ "${dockerBuild ? "1" : "0"}" = "1" ]; then
  if [ "${appOnlyDeploy ? "1" : "0"}" = "1" ] && docker volume inspect "$VOL" >/dev/null 2>&1; then
    echo "=== Docker build app only (Postgres volume $VOL untouched) ==="
    $DC -f docker/docker-compose.yml --env-file docker/.env run --rm migrate 2>/dev/null || true
    $DC -f docker/docker-compose.yml --env-file docker/.env build app
    BUILD_OK=$?
    if [ "$BUILD_OK" -eq 0 ]; then
      $DC -f docker/docker-compose.yml --env-file docker/.env up -d --no-deps --force-recreate app
    else
      echo "WARNING: Docker build failed — keeping previous app container if any."
      docker start flame9-app-1 2>/dev/null || true
    fi
  else
    echo "=== Full stack build (DEPLOY_FULL_STACK=1 or first install) ==="
    $DC -f docker/docker-compose.yml --env-file docker/.env up -d --build
    $DC -f docker/docker-compose.yml logs migrate --tail 40 2>/dev/null || true
  fi
fi
set -e
$DC -f docker/docker-compose.yml ps 2>/dev/null || true
echo "OK — Postgres in Docker; app http://31.97.215.18:5678"
`;

function execRemoteScript(conn) {
  return new Promise((resolve, reject) => {
    console.log("[deploy] Running server install...");
    conn.exec("bash -s", (execErr, stream) => {
      if (execErr) return reject(execErr);
      stream
        .on("data", (d) => process.stdout.write(d))
        .stderr.on("data", (d) => process.stderr.write(d));
      stream.on("close", (code) => {
        conn.end();
        if (code) reject(new Error(`remote exit ${code}`));
        else resolve();
      });
      stream.end(remoteScript);
    });
  });
}

function runRemote() {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    conn
      .on("ready", () => {
        if (skipUpload) {
          console.log("[deploy] SKIP_UPLOAD — using existing tarball:", remoteTar);
          execRemoteScript(conn).then(resolve).catch(reject);
          return;
        }
        conn.sftp(async (err, sftp) => {
          if (err) return reject(err);
          try {
            console.log("[deploy] Uploading →", remoteTar);
            await uploadWithProgress(sftp, localTar, remoteTar);
            await execRemoteScript(conn);
            resolve();
          } catch (e) {
            conn.end();
            reject(e);
          }
        });
      })
      .on("error", (err) => {
        if (err.level === "client-authentication") {
          reject(
            new Error(
              `SSH login failed for ${user}@${host} — check DEPLOY_PASS (root VPS password, not SMTP_PASS).`
            )
          );
          return;
        }
        reject(err);
      })
      .connect({
        host,
        port: Number(process.env.DEPLOY_PORT || 22),
        username: user,
        password,
        readyTimeout: 120000,
        keepaliveInterval: 15000,
        keepaliveCountMax: 40,
      });
  });
}

if (gitPullOnly) {
  console.log("[deploy] Git pull on server only (no pack, no upload).");
} else if (!skipUpload) buildArchive();
else console.log("[deploy] Packing skipped (extract-only).");
await runRemote();
console.log("[deploy] Done.");