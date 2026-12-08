/**
 * SSH to VPS, upload menu seed files, run against main Postgres (localhost from VPS).
 */
import { Client } from "ssh2";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const envText = fs.readFileSync(path.join(root, ".env.local"), "utf8");
const pick = (k) =>
  envText.match(new RegExp(`^${k}=(.+)$`, "m"))?.[1]?.trim().replace(/^["']|["']$/g, "") || "";

const dbUrl = pick("DIRECT_DATABASE_URL") || pick("DATABASE_URL");
const shopId = pick("PUBLIC_MENU_SHOP_ID") || pick("NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID") || "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const esc = (s) => s.replace(/'/g, "'\\''");

if (!process.env.DEPLOY_PASS) {
  console.error("Set DEPLOY_PASS");
  process.exit(1);
}
if (!dbUrl) {
  console.error("DIRECT_DATABASE_URL missing in .env.local");
  process.exit(1);
}

const remoteDir = "/home/falconswift-flame9/cafe-flame9";
const files = [
  "scripts/seed-flame9-postgres-menu.ts",
  "src/lib/local-sqlite/flame9-full-menu-catalog-seed.ts",
  "src/lib/local-sqlite/seed-data.ts",
];

const bash = `set -e
cd ${remoteDir}
export DIRECT_DATABASE_URL='${esc(dbUrl)}'
export DATABASE_URL='${esc(dbUrl)}'
export PUBLIC_MENU_SHOP_ID='${shopId}'
docker run --rm \\
  -v "${remoteDir}:/app" -w /app \\
  -e DIRECT_DATABASE_URL -e DATABASE_URL -e PUBLIC_MENU_SHOP_ID \\
  --network host \\
  node:22-bookworm-slim bash -lc "apt-get update -qq && apt-get install -y -qq python3 make g++ >/dev/null && npm ci && npx tsx scripts/seed-flame9-postgres-menu.ts '${shopId}'"
`;

const c = new Client();
c.on("ready", () =>
  c.sftp((err, sftp) => {
    if (err) throw err;
    (async () => {
      for (const f of files) {
        const local = path.join(root, f);
        const remote = `${remoteDir}/${f}`;
        await new Promise((res, rej) =>
          sftp.fastPut(local, remote, (e) => (e ? rej(e) : res()))
        );
        console.log("uploaded", f);
      }
      c.exec(bash, (e, s) => {
        s.on("data", (d) => process.stdout.write(d));
        s.stderr.on("data", (d) => process.stderr.write(d));
        s.on("close", (code) => {
          c.end();
          process.exit(code ?? 0);
        });
      });
    })().catch((e) => {
      console.error(e);
      process.exit(1);
    });
  })
);
c.connect({
  host: process.env.DEPLOY_HOST || "31.97.215.18",
  username: "root",
  password: process.env.DEPLOY_PASS,
  readyTimeout: 120000,
});