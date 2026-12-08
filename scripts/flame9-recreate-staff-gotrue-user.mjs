/**
 * Recreate SQL-broken auth user via GoTrue admin (same UUID) — fixes aud + password.
 * Usage: node scripts/flame9-recreate-staff-gotrue-user.mjs email@shop password
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "ssh2";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const email = (process.argv[2] || "").trim().toLowerCase();
const password = process.argv[3] || "";

if (!email || password.length < 4) {
  console.error("Usage: node scripts/flame9-recreate-staff-gotrue-user.mjs <email> <password>");
  process.exit(1);
}

function load(k) {
  for (const name of [".env.local", ".env"]) {
    const p = path.join(root, name);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.trim().match(new RegExp(`^${k}=(.*)$`));
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    }
  }
  return "";
}

function parseEnv(raw) {
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const i = line.indexOf("=");
    if (i > 0) env[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return env;
}

const c = new Client();
c.on("ready", () => {
  c.exec("cat /home/falconswift-flame9/flame9-src/docker/.env", async (err, stream) => {
    let raw = "";
    stream.on("data", (d) => {
      raw += d;
    });
    stream.on("close", async () => {
      c.end();
      const env = parseEnv(raw);
      const base = (env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
      const srv = env.SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
      const anon = env.ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      const h = { apikey: srv, Authorization: `Bearer ${srv}`, "Content-Type": "application/json" };

      const profRes = await fetch(
        `${base}/rest/v1/user_profiles?select=id,name,email&email=eq.${encodeURIComponent(email)}`,
        { headers: { ...h, Accept: "application/json" } }
      );
      const prof = await profRes.json();
      const id = prof?.[0]?.id;
      const name = prof?.[0]?.name || "";
      if (!id) {
        console.error("No user_profiles for", email);
        process.exit(1);
      }

      const del = await fetch(`${base}/auth/v1/admin/users/${id}`, {
        method: "DELETE",
        headers: h,
      });
      console.log("DELETE auth user", del.status, (await del.text()).slice(0, 80));

      const post = await fetch(`${base}/auth/v1/admin/users`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({
          id,
          email,
          password,
          email_confirm: true,
          user_metadata: { name, email },
          app_metadata: { provider: "email", providers: ["email"] },
        }),
      });
      const pt = await post.text();
      console.log("POST auth user", post.status, pt.slice(0, 200));

      const u = await (await fetch(`${base}/auth/v1/admin/users/${id}`, { headers: h })).json();
      console.log("aud:", JSON.stringify(u.aud), "identities:", u.identities?.length ?? 0);

      const login = await fetch(`${base}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { apikey: anon, "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      console.log("login", login.status, (await login.text()).slice(0, 120));
    });
  });
});
c.connect({
  host: load("DEPLOY_HOST") || "31.97.215.18",
  username: load("DEPLOY_USER") || "falconswift-flame9",
  password: load("DEPLOY_PASS"),
  readyTimeout: 120000,
});