/** Verify: identity + GoTrue admin PUT password → password grant works */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "ssh2";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const testEmail = (process.argv[2] || "chahier@flame9.pizza").toLowerCase();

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
      const h = { apikey: srv, Authorization: `Bearer ${srv}` };

      const profRes = await fetch(
        `${base}/rest/v1/user_profiles?select=id,email&email=eq.${encodeURIComponent(testEmail)}`,
        { headers: { ...h, Accept: "application/json" } }
      );
      const prof = await profRes.json();
      const id = prof?.[0]?.id;
      if (!id) {
        console.error("No profile for", testEmail);
        process.exit(1);
      }

      await fetch(`${base}/rest/v1/rpc/hx_ensure_staff_email_identity`, {
        method: "POST",
        headers: { ...h, "Content-Type": "application/json" },
        body: JSON.stringify({ p_user_id: id, p_email: testEmail }),
      });

      const ures = await fetch(`${base}/auth/v1/admin/users/${id}`, { headers: h });
      const u = await ures.json();
      console.log(testEmail, "identities:", u.identities?.length ?? 0);

      // Do NOT leave a real password — only probe: login before PUT with bogus pw
      const probe = await fetch(`${base}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { apikey: anon, "Content-Type": "application/json" },
        body: JSON.stringify({ email: testEmail, password: "__probe_only__" }),
      });
      console.log("probe (wrong pw) HTTP", probe.status);

      const putPw = process.argv[3];
      if (putPw) {
        const put = await fetch(`${base}/auth/v1/admin/users/${id}`, {
          method: "PUT",
          headers: { ...h, "Content-Type": "application/json" },
          body: JSON.stringify({ password: putPw, email_confirm: true }),
        });
        console.log("admin PUT HTTP", put.status, (await put.text()).slice(0, 80));

        const login = await fetch(`${base}/auth/v1/token?grant_type=password`, {
          method: "POST",
          headers: { apikey: anon, "Content-Type": "application/json" },
          body: JSON.stringify({ email: testEmail, password: putPw }),
        });
        const lb = await login.text();
        console.log("login HTTP", login.status, lb.slice(0, 100));
      } else {
        console.log("Pass 3rd arg to test PUT+login (dev only).");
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