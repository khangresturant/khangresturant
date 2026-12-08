import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === "node_modules" || ent.name === ".next") continue;
      walk(p, out);
    } else if (/\.(ts|tsx)$/.test(ent.name)) out.push(p);
  }
  return out;
}

function topLevelCols(select) {
  const cols = [];
  let depth = 0;
  let cur = "";
  for (const ch of select) {
    if (ch === "(") {
      depth++;
      if (depth === 1) {
        const name = cur.trim().replace(/^[!\s]+/, "");
        if (name && !name.includes(" ")) cols.push(name);
        cur = "";
      }
      continue;
    }
    if (ch === ")") {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth === 0 && ch === ",") {
      const name = cur.trim();
      if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) cols.push(name);
      cur = "";
      continue;
    }
    if (depth === 0) cur += ch;
  }
  const name = cur.trim();
  if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) cols.push(name);
  return cols.filter((c) => c !== "*");
}

const needed = new Map();
function add(table, col) {
  if (!table || !col) return;
  if (!needed.has(table)) needed.set(table, new Set());
  needed.get(table).add(col);
}

for (const file of walk(src)) {
  const text = fs.readFileSync(file, "utf8");
  const re = /\.from\(\s*["']([a-zA-Z0-9_]+)["']\s*\)/g;
  let m;
  while ((m = re.exec(text))) {
    const table = m[1];
    const window = text.slice(m.index, m.index + 900);
    const sel = window.match(/\.select\(\s*["'`]([^"'`]*)["'`]/);
    if (sel) for (const col of topLevelCols(sel[1])) add(table, col);
    const upd = window.match(/\.update\(\s*\{([\s\S]{0,700}?)\}/);
    if (upd) {
      for (const key of upd[1].matchAll(/(?:^|[,{\n])\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g)) {
        add(table, key[1]);
      }
    }
  }
}

const schemaPath = process.argv[2];
if (!schemaPath) {
  const lines = [];
  for (const [table, cols] of [...needed.entries()].sort()) {
    lines.push(`${table}\t${[...cols].sort().join(",")}`);
  }
  process.stdout.write(lines.join("\n"));
  process.exit(0);
}

const live = new Map();
for (const line of fs.readFileSync(schemaPath, "utf8").split(/\r?\n/)) {
  const [table, col] = line.split("|");
  if (!table || !col) continue;
  if (!live.has(table)) live.set(table, new Set());
  live.get(table).add(col.trim());
}

const missing = [];
for (const [table, cols] of needed) {
  if (!live.has(table)) continue;
  for (const col of cols) {
    if (!live.get(table).has(col)) missing.push(`${table}.${col}`);
  }
}
missing.sort();
console.log(missing.join("\n"));
console.error("missing", missing.length);
