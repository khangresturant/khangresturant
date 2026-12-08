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
  c.exec(`cat ${envPath} 2>/dev/null || cat /home/falconswift-flame9/cafe-flame9/docker/.env`, async (err, stream) => {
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
      const anon = env.ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      const srv = env.SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
      const jwtLen = (env.JWT_SECRET || "").length;

      console.log("=== CONFIG ===");
      console.log("supabase_url:", base);
      console.log("jwt_secret_len:", jwtLen);
      console.log("service_role_len:", (srv || "").length);
      console.log("anon_len:", (anon || "").length);

      if (!base || !srv) {
        console.error("Missing BASE or SERVICE_ROLE in docker/.env");
        process.exit(1);
      }

      const adminHeaders = {
        apikey: srv,
        Authorization: `Bearer ${srv}`,
      };

      console.log("\n=== ADMIN USERS (GoTrue) ===");
      const usersRes = await fetch(`${base}/auth/v1/admin/users?page=1&per_page=50`, {
        headers: adminHeaders,
      });
      const usersText = await usersRes.text();
      console.log("admin/users HTTP", usersRes.status);
      if (!usersRes.ok) {
        console.log(usersText.slice(0, 400));
      } else {
        let usersJson;
        try {
          usersJson = JSON.parse(usersText);
        } catch {
          console.log(usersText.slice(0, 400));
          usersJson = null;
        }
        const list = usersJson?.users ?? usersJson ?? [];
        if (Array.isArray(list)) {
          for (const u of list.slice(0, 20)) {
            const idents = u.identities?.length ?? 0;
            console.log(
              `- ${u.email} id=${String(u.id).slice(0, 8)}… confirmed=${!!u.email_confirmed_at} identities=${idents}`
            );
          }
          console.log("total_users_in_page:", list.length);
        }
      }

      console.log("\n=== USER_PROFILES (staff, service role) ===");
      const profUrl = `${base}/rest/v1/user_profiles?select=id,email,role,name,permissions&order=name.asc&limit=20`;
      const profRes = await fetch(profUrl, { headers: { ...adminHeaders, Accept: "application/json" } });
      const profiles = await profRes.json();
      if (!profRes.ok) {
        console.log("profiles error", profRes.status, JSON.stringify(profiles).slice(0, 300));
      } else {
        for (const p of profiles) {
          const offline = p.permissions?.is_offline;
          if (offline) continue;
          console.log(
            `- ${p.name} role=${p.role} email=${p.email} id=${String(p.id).slice(0, 8)}…`
          );
        }
      }

      console.log("\n=== LOGIN TEST admin ===");
      const adminLogin = await fetch(`${base}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { apikey: anon, "Content-Type": "application/json" },
        body: JSON.stringify({ email: "admin@flame9.pizza", password: "admin123" }),
      });
      const adminBody = await adminLogin.text();
      console.log("admin login HTTP", adminLogin.status, adminBody.slice(0, 100));

      const staffRow =
        Array.isArray(profiles) &&
        profiles.find(
          (p) =>
            p.role &&
            p.role !== "superadmin" &&
            !p.permissions?.is_offline &&
            p.email &&
            !String(p.email).includes("@shop.local")
        );
      const staffEmail = staffRow?.email;

      if (staffRow?.id) {
        console.log("\n=== GOTRUE lookup by profile id ===");
        const byId = await fetch(`${base}/auth/v1/admin/users/${staffRow.id}`, {
          headers: adminHeaders,
        });
        const byIdText = await byId.text();
        console.log("GET admin/users/{profileId} HTTP", byId.status, byIdText.slice(0, 320));
        try {
          const ju = JSON.parse(byIdText);
          console.log(
            "staff_identities:",
            ju.identities?.length ?? 0,
            "created:",
            ju.created_at,
            "last_sign_in:",
            ju.last_sign_in_at
          );
        } catch {
          /* ignore */
        }
      }

      if (staffEmail) {
        console.log("\n=== LOGIN TEST staff (wrong password probe) ===");
        console.log("staff_email:", staffEmail.toLowerCase());
        const staffLogin = await fetch(`${base}/auth/v1/token?grant_type=password`, {
          method: "POST",
          headers: { apikey: anon, "Content-Type": "application/json" },
          body: JSON.stringify({
            email: staffEmail.toLowerCase(),
            password: "__wrong_probe__",
          }),
        });
        const st = await staffLogin.text();
        console.log("staff probe HTTP", staffLogin.status, st.slice(0, 220));
        // 400 invalid credentials = user EXISTS in GoTrue
        // 400 user not found = different message sometimes
      }

      console.log("\n=== SYNC API reachable? ===");
      const ping = await fetch("https://flame9.falconswift.online/api/staff/sync-gotrue-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      console.log("sync-gotrue API HTTP", ping.status, "(401 expected without admin cookie)");

      console.log("\n=== DIAGNOSIS HINTS ===");
      console.log(
        "- If admin/users HTTP 401/403: SERVICE_ROLE_KEY does not match JWT_SECRET in auth container."
      );
      console.log(
        "- If profile exists but email absent in admin/users: SQL create_staff_user ran but GoTrue user missing."
      );
      console.log(
        "- If staff probe says invalid login credentials: user exists; password wrong OR hash not from GoTrue."
      );
      console.log(
        "- If sync-gotrue API 404: app image old (docker rebuild failed) — password sync never runs."
      );
    });
  });
});
c.on("error", (e) => console.error("SSH", e.message));
c.connect({
  host: load("DEPLOY_HOST") || "31.97.215.18",
  username: load("DEPLOY_USER") || "falconswift-flame9",
  password: load("DEPLOY_PASS"),
  readyTimeout: 120000,
});