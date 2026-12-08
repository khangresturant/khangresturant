/**
 * Ship a Node.js binary for the embedded Next server (better-sqlite3 matches system Node, not Electron).
 */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.join(__dirname, "..");
const destDir = path.join(root, "runtime", "win");
const destExe = path.join(destDir, "node.exe");

function findSystemNode() {
  if (process.env.NODE_BINARY && fs.existsSync(process.env.NODE_BINARY)) {
    return process.env.NODE_BINARY;
  }
  const candidates = [
    process.execPath,
    "C:\\Program Files\\nodejs\\node.exe",
    "C:\\Program Files (x86)\\nodejs\\node.exe",
  ];
  for (const p of candidates) {
    try {
      if (p.toLowerCase().endsWith("node.exe") && fs.existsSync(p)) return p;
    } catch {
      /* ignore */
    }
  }
  try {
    const which = execFileSync("where.exe", ["node"], { encoding: "utf8" }).trim();
    const first = which.split(/\r?\n/)[0];
    if (first && fs.existsSync(first)) return first;
  } catch {
    /* ignore */
  }
  return null;
}

function main() {
  const src = findSystemNode();
  if (!src) {
    console.error("[bundle-node-runtime] node.exe not found. Install Node.js 20+ on build PC.");
    process.exit(1);
  }
  fs.mkdirSync(destDir, { recursive: true });
  fs.copyFileSync(src, destExe);
  console.log("[bundle-node-runtime] Copied", src, "→", destExe);
}

main();