/**
 * Desktop EXE must bake local SQLite flags into the Next.js client bundle at build time.
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");

const standaloneDir = path.join(root, ".next", "standalone");
if (fs.existsSync(standaloneDir)) {
  try {
    fs.rmSync(standaloneDir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

const env = {
  ...process.env,
  NEXT_PUBLIC_BRAND: "flame9",
  NEXT_PUBLIC_USE_LOCAL_SQLITE: "true",
  NEXT_PUBLIC_USE_MOCK: "false",
  NEXT_PUBLIC_PERMANENT_LICENSE: "true",
  NEXT_STANDALONE: process.env.NEXT_STANDALONE || "true",
};

console.log("[electron-next-build] Flame 9 cafe local SQLite (not grocery mock, not cloud)");

const result = spawnSync(
  process.platform === "win32" ? "npx.cmd" : "npx",
  ["next", "build"],
  { cwd: root, env, stdio: "inherit", shell: process.platform === "win32" }
);

process.exit(result.status ?? 1);