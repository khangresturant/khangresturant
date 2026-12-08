/**
 * Apply supabase/migrations/*.sql in filename order to DATABASE_URL or DIRECT_DATABASE_URL.
 * Tracks applied files in public.schema_migrations (creates table if missing).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

function loadEnvLocal() {
  const envPath = path.join(root, ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!m) continue;
    let val = m[2].trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[m[1]]) process.env[m[1]] = val;
  }
}

loadEnvLocal();

const conn =
  process.env.DIRECT_DATABASE_URL ||
  process.env.DATABASE_URL ||
  process.env.SUPABASE_DB_URL;

if (!conn) {
  console.error("Set DIRECT_DATABASE_URL or DATABASE_URL in .env.local");
  process.exit(1);
}

const migrationsDir = path.join(root, "supabase", "migrations");
const files = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

async function main() {
  const client = new pg.Client({
    connectionString: conn,
    ssl: conn.includes("sslmode=require") ? { rejectUnauthorized: false } : undefined,
  });
  await client.connect();

  await client.query(`
    CREATE TABLE IF NOT EXISTS public.schema_migrations (
      filename text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    );
  `);

  const { rows: applied } = await client.query(
    "SELECT filename FROM public.schema_migrations"
  );
  const done = new Set(applied.map((r) => r.filename));

  let ran = 0;
  let skipped = 0;

  for (const file of files) {
    if (done.has(file)) {
      skipped++;
      console.log(`skip  ${file}`);
      continue;
    }
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    console.log(`apply ${file} ...`);
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query(
        "INSERT INTO public.schema_migrations (filename) VALUES ($1)",
        [file]
      );
      await client.query("COMMIT");
      ran++;
      console.log(`ok    ${file}`);
    } catch (err) {
      await client.query("ROLLBACK");
      const msg = String(err.message || err);
      const idempotent =
        /already exists/i.test(msg) ||
        /duplicate key/i.test(msg) ||
        /cannot remove parameter defaults from existing function/i.test(msg) ||
        /policy .* already exists/i.test(msg) ||
        /relation "[^"]+" does not exist/i.test(msg);
      if (idempotent) {
        console.warn(`skip* ${file} (already on DB): ${msg}`);
        await client.query(
          "INSERT INTO public.schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING",
          [file]
        );
        skipped++;
        continue;
      }
      console.error(`fail  ${file}:`, msg);
      await client.end();
      process.exit(1);
    }
  }

  await client.end();
  console.log(`\nDone. applied=${ran} skipped=${skipped} total=${files.length}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});