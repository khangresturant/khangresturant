/**
 * After migration 20261225 is on Postgres: wipe via Supabase RPC (no docker).
 * Reads VPS docker/.env over SSH for URL + service key + menu shop id.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "ssh2";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function load(k) {
  for (const name of [".env.local", ".env"]) {
    const p = path.join(root, name);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.trim().match(new RegExp(`^${k}=(.*)$/));
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    }
  }
  return process.env[k] ?? "";
}

function sshCat() {
  return new Promise((resolve, reject) => {
    const c = new Client();
    c.on("ready", () => {
      c.exec("cat /home/falconswift-flame9/flame9-src/docker/.env", (err, s) => {
        if (err) return reject(err);
        let out = "";
        s.on("data", (d) => {
          out += d.toString();
        });
        s.on("close", (code) => {
          c.end();
          if (code !== 0) reject(new Error("env read failed"));
          else resolve(out);
        });
      });
    });
    c.on("error", reject);
    c.connect({
      host: load("DEPLOY_HOST") || "31.97.215.18",
      username: load("DEPLOY_USER") || "falconswift-flame9",
      password: load("DEPLOY_PASS"),
      readyTimeout: 60000,
    });
  });
}

function parseEnv(text) {
  const env = {};
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 1) continue;
    env[t.slice(0, i)] = t.slice(i + 1);
  }
  return env;
}

const confirm = load("FLAME9_RESET_CONFIRM") || process.env.FLAME9_RESET_CONFIRM || "";
if (confirm !== "YES_RESET_FLAME9") {
  console.error("Set FLAME9_RESET_CONFIRM=YES_RESET_FLAME9");
  process.exit(1);
}

const raw = await sshCat();
const env = parseEnv(raw);
const base = env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const key = env.SUPABASE_SERVICE_ROLE_KEY;
const shopId =
  load("FLAME9_RESET_SHOP_ID") ||
  env.NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID ||
  process.env.FLAME9_RESET_SHOP_ID ||
  "";

if (!base || !key || !shopId) {
  console.error("Missing SUPABASE URL, service key, or shop id on VPS docker/.env");
  process.exit(1);
}

const url = `${base}/rest/v1/rpc/flame9_reset_business_data`;
const res = await fetch(url, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    apikey: key,
    Authorization: `Bearer ${key}`,
  },
  body: JSON.stringify({ p_shop_id: shopId }),
});

const text = await res.text();
console.log(`HTTP ${res.status}`);
console.log(text);

if (!res.ok) process.exit(1);