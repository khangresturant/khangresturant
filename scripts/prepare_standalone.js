const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const standaloneDir = path.join(root, ".next", "standalone");

if (!fs.existsSync(standaloneDir)) {
  console.error("Standalone directory not found. Ensure next build with output: standalone completed.");
  process.exit(1);
}

// 1. Copy public/ -> .next/standalone/public/
const srcPublic = path.join(root, "public");
const destPublic = path.join(standaloneDir, "public");
if (fs.existsSync(srcPublic)) {
  console.log("Copying public/ to standalone...");
  fs.cpSync(srcPublic, destPublic, { recursive: true });
}

// 2. Copy .next/static/ -> .next/standalone/.next/static/
const srcStatic = path.join(root, ".next", "static");
const destStatic = path.join(standaloneDir, ".next", "static");
if (fs.existsSync(srcStatic)) {
  console.log("Copying .next/static/ to standalone...");
  fs.mkdirSync(path.dirname(destStatic), { recursive: true });
  fs.cpSync(srcStatic, destStatic, { recursive: true });
}

// 3. Ensure better-sqlite3 is resolvable from standalone/ (Electron embedded server cwd)
const bsSrc = path.join(root, "node_modules", "better-sqlite3");
const bsDest = path.join(standaloneDir, "node_modules", "better-sqlite3");
if (fs.existsSync(bsSrc)) {
  console.log("Copying better-sqlite3 into standalone/node_modules...");
  fs.mkdirSync(path.dirname(bsDest), { recursive: true });
  fs.cpSync(bsSrc, bsDest, { recursive: true });
}

// 4. pdf-to-printer (+ Sumatra) for /api/restaurant/thermal-print and Electron main
const ptpSrc = path.join(root, "node_modules", "pdf-to-printer");
const ptpDest = path.join(standaloneDir, "node_modules", "pdf-to-printer");
if (fs.existsSync(ptpSrc)) {
  console.log("Copying pdf-to-printer into standalone/node_modules...");
  fs.mkdirSync(path.dirname(ptpDest), { recursive: true });
  fs.cpSync(ptpSrc, ptpDest, { recursive: true });
}

console.log("Standalone preparation complete.");
