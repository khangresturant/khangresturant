import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = fs.readFileSync(path.join(root, ".env.local"), "utf8");
const pick = (k) => {
  const m = env.match(new RegExp(`^${k}=(.+)$`, "m"));
  if (!m) return "";
  return m[1].trim().replace(/^["']|["']$/g, "");
};

const urls = [pick("DIRECT_DATABASE_URL"), pick("DATABASE_URL"), pick("DATABASE_POOLER_URL")].filter(Boolean);
const cmd = urls
  .map(
    (u, i) => `
echo "=== try ${i + 1} ==="
psql "${u.replace(/"/g, '\\"')}" -c "SELECT count(*) AS shops FROM public.shops;" 2>&1 | head -8
`
  )
  .join("\n");

const c = new Client();
c.on("ready", () =>
  c.exec(cmd, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });