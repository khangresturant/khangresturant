/**
 * electron-builder bundles the whole repo node_modules (~600MB). Desktop only needs
 * .next/standalone (+ its node_modules from prepare_standalone).
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const appDir = path.join(root, "dist-electron", "win-unpacked", "resources", "app");
const rootNm = path.join(appDir, "node_modules");
const standaloneNmSrc = path.join(root, ".next", "standalone", "node_modules");
const standaloneNmDest = path.join(appDir, ".next", "standalone", "node_modules");

if (!fs.existsSync(appDir)) {
  console.error("[prune-electron-app] Missing", appDir);
  process.exit(1);
}

if (fs.existsSync(rootNm)) {
  console.log("[prune-electron-app] Removing bloated app/node_modules …");
  fs.rmSync(rootNm, { recursive: true, force: true });
}

const standaloneDir = path.join(appDir, ".next", "standalone");
if (!fs.existsSync(standaloneDir)) {
  console.error("[prune-electron-app] Missing standalone in package");
  process.exit(1);
}

if (fs.existsSync(standaloneNmSrc)) {
  if (fs.existsSync(standaloneNmDest)) {
    fs.rmSync(standaloneNmDest, { recursive: true, force: true });
  }
  console.log("[prune-electron-app] Copying .next/standalone/node_modules into package …");
  fs.cpSync(standaloneNmSrc, standaloneNmDest, { recursive: true });
} else {
  console.warn("[prune-electron-app] No source standalone/node_modules — run prepare_standalone.js");
}

console.log("[prune-electron-app] Done.");