/**
 * One-shot DB bootstrap for Docker: base schema + supabase/migrations + restaurant patches.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

const conn =
  process.env.DIRECT_DATABASE_URL ||
  process.env.DATABASE_URL ||
  process.env.SUPABASE_DB_URL;

if (!conn) {
  console.error("[migrate] Set DIRECT_DATABASE_URL");
  process.exit(1);
}

async function waitForDb(maxAttempts = 60) {
  for (let i = 0; i < maxAttempts; i++) {
    const client = new pg.Client({ connectionString: conn });
    try {
      await client.connect();
      await client.query("SELECT 1");
      await client.end();
      return;
    } catch {
      await client.end().catch(() => {});
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error("Postgres not reachable");
}

async function hasBaseSchema() {
  const client = new pg.Client({ connectionString: conn });
  await client.connect();
  const { rows } = await client.query(`
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'shops'
    LIMIT 1
  `);
  await client.end();
  return rows.length > 0;
}

function sanitizePgDump(sql) {
  return sql
    .split(/\r?\n/)
    .filter((line) => !line.startsWith("\\"))
    .join("\n");
}

async function applyBaseSchema() {
  const schemaPath = path.join(root, "cloud_schema.sql");
  if (!fs.existsSync(schemaPath)) {
    console.error("[migrate] cloud_schema.sql missing");
    process.exit(1);
  }
  const raw = fs.readFileSync(schemaPath, "utf8");
  const sql = sanitizePgDump(raw);
  const tmp = path.join(root, "docker", ".cloud_schema_sanitized.sql");
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  fs.writeFileSync(tmp, sql, "utf8");
  console.log("[migrate] Applying cloud_schema.sql (first boot, may take several minutes)...");
  const res = spawnSync("psql", [conn, "-v", "ON_ERROR_STOP=0", "-f", tmp], {
    stdio: "inherit",
    env: process.env,
  });
  if (res.status !== 0 && res.status !== null) {
    console.warn("[migrate] psql exited with", res.status, "(some idempotent errors may be ok)");
  }
}

function runNodeScript(rel) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) {
    console.warn("[migrate] skip missing", rel);
    return;
  }
  console.log("[migrate] run", rel);
  const res = spawnSync(process.execPath, [full], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, DIRECT_DATABASE_URL: conn, DATABASE_URL: conn },
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

async function main() {
  console.log("[migrate] Waiting for Postgres...");
  await waitForDb();

  if (!(await hasBaseSchema())) {
    await applyBaseSchema();
  } else {
    console.log("[migrate] Base schema present — skip cloud_schema");
  }

  runNodeScript("scripts/apply-supabase-migrations.mjs");
  runNodeScript("deploy_restaurant_schema.js");
  runNodeScript("scripts/apply_restaurant_migrations.js");

  console.log("[migrate] All migrations finished.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});