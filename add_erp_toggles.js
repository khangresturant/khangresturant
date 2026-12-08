const { Client } = require("pg");
const fs = require("fs");
const path = require("path");

let connectionString =
  process.env.SUPABASE_DB_URL || process.env.DATABASE_URL || process.env.DIRECT_DATABASE_URL;
if (!connectionString) {
  const envPath = path.resolve(__dirname, ".env.local");
  if (fs.existsSync(envPath)) {
    const match = fs.readFileSync(envPath, "utf-8").match(/^DATABASE_URL=(.+)$/m);
    if (match) connectionString = match[1].trim().replace(/^["']|["']$/g, "");
  }
}
if (!connectionString) {
  console.error('Set SUPABASE_DB_URL or DATABASE_URL');
  process.exit(1);
}

async function migrate() {
  const isNeon =
    connectionString.includes("neon.tech") ||
    connectionString.includes("sslmode=require");
  const client = new Client({
    connectionString,
    ssl: isNeon ? { rejectUnauthorized: false } : false,
  });
  try {
    await client.connect();
    console.log('Connected to DB');
    const sql = `
      ALTER TABLE shops ADD COLUMN IF NOT EXISTS has_payroll BOOLEAN DEFAULT false;
      ALTER TABLE shops ADD COLUMN IF NOT EXISTS has_tax BOOLEAN DEFAULT false;
      ALTER TABLE shops ADD COLUMN IF NOT EXISTS has_assets_rec BOOLEAN DEFAULT false;
      NOTIFY pgrst, 'reload schema';
    `;
    await client.query(sql);
    console.log('Success');
  } catch (err) {
    console.error(err);
  } finally {
    await client.end();
  }
}
migrate();
