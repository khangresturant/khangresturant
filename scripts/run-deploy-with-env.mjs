import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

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

const pass = loadDeployEnvVar("DEPLOY_PASS");
if (!pass) {
  console.error("Set DEPLOY_PASS in .env.local (falconswift-flame9 SSH — not SMTP_PASS)");
  process.exit(1);
}

function loadGitHubTokenForDeploy() {
  const fromEnv =
    loadDeployEnvVar("DEPLOY_GITHUB_TOKEN") || process.env.GITHUB_TOKEN || "";
  if (fromEnv) return fromEnv;
  const r = spawnSync("git", ["credential", "fill"], {
    input: "protocol=https\nhost=github.com\n\n",
    encoding: "utf8",
    cwd: root,
  });
  const m = r.stdout?.match(/^password=(.+)$/m);
  return m?.[1]?.trim() || "";
}

process.env.DEPLOY_PASS = pass;
// .env.local pehle — purani shell mein DEPLOY_USER=root reh jaye to overwrite na ho
const userFromFile = loadDeployEnvVar("DEPLOY_USER");
const hostFromFile = loadDeployEnvVar("DEPLOY_HOST");
process.env.DEPLOY_USER = userFromFile || process.env.DEPLOY_USER || "falconswift-flame9";
process.env.DEPLOY_HOST = hostFromFile || process.env.DEPLOY_HOST || "31.97.215.18";
console.log(`[deploy] SSH ${process.env.DEPLOY_USER}@${process.env.DEPLOY_HOST}`);
if (process.argv.includes("--full")) {
  process.env.DEPLOY_FULL_STACK = "1";
  process.env.DEPLOY_APP_ONLY = "0";
  process.env.DEPLOY_SIMPLE = "0";
  process.env.DEPLOY_DOCKER_BUILD = "1";
}
if (process.argv.includes("--docker-build")) {
  process.env.DEPLOY_SIMPLE = "0";
  process.env.DEPLOY_DOCKER_BUILD = "1";
}
if (process.argv.includes("--code-only")) {
  process.env.SKIP_DOCKER = "1";
}
if (process.argv.includes("--extract-only")) {
  process.env.DEPLOY_SKIP_UPLOAD = "1";
  process.env.SKIP_UPLOAD = "1";
  process.env.DEPLOY_SIMPLE = "0";
  process.env.DEPLOY_DOCKER_BUILD = "1";
}
if (process.argv.includes("--git-pull")) {
  process.env.DEPLOY_GIT_PULL = "1";
  process.env.DEPLOY_SKIP_UPLOAD = "1";
  process.env.SKIP_UPLOAD = "1";
  process.env.DEPLOY_SIMPLE = "0";
  process.env.DEPLOY_DOCKER_BUILD = "1";
  const ghUser = loadDeployEnvVar("DEPLOY_GITHUB_USER");
  if (ghUser) process.env.DEPLOY_GITHUB_USER = ghUser;
  const ghFromEnv = loadDeployEnvVar("DEPLOY_GITHUB_TOKEN");
  const gh = ghFromEnv || loadGitHubTokenForDeploy();
  if (gh) {
    process.env.DEPLOY_GITHUB_TOKEN = gh;
    console.log("[deploy] GitHub credentials loaded for private repo clone on VPS.");
  } else {
    console.warn(
      "[deploy] No DEPLOY_GITHUB_TOKEN — clone works only if ahmad17676/flame9 is public."
    );
  }
}
// Default: simple (no image rebuild). Same as omitting flags.
if (!process.argv.includes("--docker-build") && !process.argv.includes("--full")) {
  process.env.DEPLOY_SIMPLE = "1";
}

const script = path.join(root, "scripts", "remote-deploy-flame9.mjs");
const r = spawnSync(process.execPath, [script], {
  cwd: root,
  env: process.env,
  stdio: "inherit",
});
process.exit(r.status ?? 1);