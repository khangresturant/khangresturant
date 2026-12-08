/** Emergency repair: call hx_ensure_staff_email_identity via PostgREST (no docker). */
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

const envPath = "/home/falconswift-flame9/flame9-src/docker/.env";

const c = new Client();
c.on("ready", () => {
  c.exec(`cat ${envPath}`, async (err, stream) => {
    if (err) {
      console.error(err);
      process.exit(1);
    }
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

      const profRes = await fetch(
        `${base}/rest/v1/user_profiles?select=id,email,role,permissions&permissions->>is_offline=neq.true`,
        { headers: { apikey: srv, Authorization: `Bearer ${srv}`, Accept: "application/json" } }
      );
      const profiles = await profRes.json();
      if (!profRes.ok) {
        console.error("profiles", profRes.status, profiles);
        process.exit(1);
      }

      for (const p of profiles) {
        if (!p.email || String(p.email).includes("@shop.local") || p.role === "superadmin") continue;
        const em = String(p.email).trim().toLowerCase();
        const rpc = await fetch(`${base}/rest/v1/rpc/hx_ensure_staff_email_identity`, {
          method: "POST",
          headers: {
            apikey: srv,
            Authorization: `Bearer ${srv}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ p_user_id: p.id, p_email: em }),
        });
        const body = await rpc.text();
        console.log(p.email, "RPC", rpc.status, body.slice(0, 120));

        const userRes = await fetch(`${base}/auth/v1/admin/users/${p.id}`, {
          headers: { apikey: srv, Authorization: `Bearer ${srv}` },
        });
        const u = await userRes.json();
        console.log("  identities:", u.identities?.length ?? 0);
      }

      const staff = profiles.find(
        (p) => p.role !== "superadmin" && p.email && !String(p.email).includes("@shop.local")
      );
      if (staff?.email) {
        console.log("\nTip: reset password in Staff → Edit → Save after migration 69a73b1 applied on DB.");
      }
    });
  });
});
c.connect({
  host: load("DEPLOY_HOST") || "31.97.215.18",
  username: load("DEPLOY_USER") || "falconswift-flame9",
  password: load("DEPLOY_PASS"),
  readyTimeout: 120000,
});