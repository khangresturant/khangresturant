/**
 * DB + Supabase connectivity report (no secrets printed).
 * node scripts/diagnose-db-connection.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadEnv() {
  const envPath = path.join(root, ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!m) continue;
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'")))
      val = val.slice(1, -1);
    if (!process.env[m[1]]) process.env[m[1]] = val;
  }
}

loadEnv();

function maskUrl(url) {
  if (!url) return "(not set)";
  try {
    const u = new URL(url.replace(/^postgresql:\/\//, "https://"));
    if (url.startsWith("postgresql")) {
      const host = url.match(/@([^/]+)/)?.[1] || u.host;
      return `postgres://***@${host}/...`;
    }
    return `${u.origin}${u.pathname}`;
  } catch {
    return url.slice(0, 40) + "...";
  }
}

const report = {
  env: {
    NEXT_PUBLIC_SUPABASE_URL: maskUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
    DATABASE_URL: maskUrl(process.env.DATABASE_URL),
    DIRECT_DATABASE_URL: maskUrl(process.env.DIRECT_DATABASE_URL),
    hasServiceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
    hasAnon: Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()),
  },
  rest: {},
  auth: {},
  postgres: {},
  data: {},
};

const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
const service = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || anon;

async function restCheck(label, path, key = service) {
  if (!baseUrl || !key) {
    report.rest[label] = { ok: false, detail: "missing URL or key" };
    return;
  }
  const t0 = Date.now();
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(30_000),
    });
    const ms = Date.now() - t0;
    report.rest[label] = {
      ok: res.ok,
      status: res.status,
      ms,
      detail: res.ok ? "OK" : (await res.text()).slice(0, 120),
    };
  } catch (e) {
    report.rest[label] = { ok: false, ms: Date.now() - t0, detail: e.message };
  }
}

async function authHealth() {
  if (!baseUrl || !anon) {
    report.auth.health = { ok: false, detail: "missing URL or anon key" };
    return;
  }
  const t0 = Date.now();
  try {
    const res = await fetch(`${baseUrl}/auth/v1/health`, {
      headers: { apikey: anon },
      signal: AbortSignal.timeout(30_000),
    });
    report.auth.health = { ok: res.ok, status: res.status, ms: Date.now() - t0 };
  } catch (e) {
    report.auth.health = { ok: false, detail: e.message, ms: Date.now() - t0 };
  }
}

async function postgresCheck() {
  const conn =
    process.env.DIRECT_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    "";
  if (!conn) {
    report.postgres = { ok: false, detail: "DATABASE_URL not set" };
    return;
  }
  const client = new pg.Client({
    connectionString: conn,
    ssl: conn.includes("sslmode=require") ? { rejectUnauthorized: false } : undefined,
    connectionTimeoutMillis: 12_000,
  });
  const t0 = Date.now();
  try {
    await client.connect();
    const shops = await client.query("SELECT COUNT(*)::int c FROM shops");
    const products = await client.query("SELECT COUNT(*)::int c FROM products");
    const flame6 = await client.query(
      "SELECT COUNT(*)::int c FROM products WHERE shop_id = $1",
      ["0e83faa2-26f9-4776-886c-f593f0f19dc7"]
    );
    report.postgres = {
      ok: true,
      ms: Date.now() - t0,
      shops: shops.rows[0].c,
      products: products.rows[0].c,
      flame6_products: flame6.rows[0].c,
    };
  } catch (e) {
    report.postgres = { ok: false, ms: Date.now() - t0, detail: e.message, code: e.code };
  } finally {
    try {
      await client.end();
    } catch {
      /* ignore */
    }
  }
}

await authHealth();
await restCheck("shops_list", "/rest/v1/shops?select=id,name&limit=3");
await restCheck("products_head", "/rest/v1/products?select=id&limit=1");
await restCheck(
  "flame6_products",
  "/rest/v1/products?shop_id=eq.0e83faa2-26f9-4776-886c-f593f0f19dc7&select=id",
  service
);
await postgresCheck();

report.data.summary =
  report.postgres.ok
    ? "Direct Postgres: reachable"
    : `Direct Postgres: FAILED (${report.postgres.detail})`;
report.data.restSummary =
  report.rest.flame6_products?.ok
    ? `REST (Flame 6 products): OK (${report.rest.flame6_products.status})`
    : `REST: issue on flame6_products — ${report.rest.flame6_products?.detail || "?"}`;

console.log(JSON.stringify(report, null, 2));