/**
 * Dev helper: run Electron shell against live Flame9 (same as packaged EXE).
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const electronPath = require("electron");

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
process.env.ELECTRON_APP_URL =
  process.env.ELECTRON_APP_URL || "https://khangresturant.falconswift.online";

const child = spawn(electronPath, ["."], {
  cwd: root,
  stdio: "inherit",
  env: process.env,
});

child.on("exit", (code) => process.exit(code ?? 0));