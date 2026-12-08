import { NextRequest, NextResponse } from "next/server";
import { readTableRows } from "@/lib/local-sqlite/database";
import { ensureTableSeeded } from "@/lib/local-sqlite/seed";
import {
  FLAME9_LOCAL_LOGINS,
  FLAME9_LOCAL_USER_ID,
  FLAME9_STAFF_USER_ID,
} from "@/lib/local-sqlite/seed-data";
import { usesLocalDatabase } from "@/lib/config";

export const runtime = "nodejs";

const LOCAL_STAFF_CREDS_TABLE = "local_staff_credentials";

type CredsRow = {
  email: string;
  userId: string;
  password: string;
};

type ProfileRow = {
  id: string;
  shop_id?: string | null;
  name?: string | null;
  role?: string | null;
};

function profileHintsForUserId(userId: string): {
  shopId: string | null;
  name: string | null;
  role: string | null;
} {
  const profiles = ensureTableSeeded("user_profiles") as ProfileRow[];
  const profile = profiles.find((p) => p.id === userId);
  return {
    shopId: profile?.shop_id ?? null,
    name: profile?.name ?? null,
    role: profile?.role ?? null,
  };
}

export async function POST(request: NextRequest) {
  if (!usesLocalDatabase()) {
    return NextResponse.json(
      { error: "Local sign-in is only for SQLite / offline mode." },
      { status: 400 }
    );
  }

  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "").trim();
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password required" }, { status: 400 });
  }

  const demo = [FLAME9_LOCAL_LOGINS.admin, FLAME9_LOCAL_LOGINS.staff].find(
    (a) => a.email === email && a.password === password
  );
  if (demo) {
    const id =
      demo.role === "superadmin" ? FLAME9_LOCAL_USER_ID : FLAME9_STAFF_USER_ID;
    const profile = profileHintsForUserId(id);
    return NextResponse.json({
      user: { id, email: demo.email },
      profile: {
        shopId: profile.shopId,
        name: profile.name,
        role: profile.role ?? demo.role,
      },
    });
  }

  let sqliteCreds: CredsRow[] = [];
  try {
    sqliteCreds = readTableRows(LOCAL_STAFF_CREDS_TABLE) as CredsRow[];
  } catch {
    sqliteCreds = [];
  }
  const credRow = sqliteCreds.find((r) => r.email === email);
  if (credRow) {
    if (credRow.password === password && credRow.userId) {
      const profile = profileHintsForUserId(credRow.userId);
      return NextResponse.json({
        user: { id: credRow.userId, email },
        profile: {
          shopId: profile.shopId,
          name: profile.name,
          role: profile.role,
        },
      });
    }
    return NextResponse.json({ error: "Wrong password for this email." }, { status: 401 });
  }

  const profiles = ensureTableSeeded("user_profiles") as {
    id: string;
    email?: string | null;
    permissions?: { is_offline?: boolean } | null;
  }[];

  const profile = profiles.find(
    (p) => String(p.email ?? "").trim().toLowerCase() === email
  );

  if (profile?.permissions?.is_offline === true) {
    return NextResponse.json(
      {
        error:
          "Offline staff cannot sign in. Staff → Edit → turn OFF Offline Employee, add email + password, Save.",
      },
      { status: 401 }
    );
  }

  if (profile) {
    return NextResponse.json(
      {
        error:
          "No password saved for this email. Admin: Staff → Edit → New Password → Save, then login.",
      },
      { status: 401 }
    );
  }

  return NextResponse.json(
    { error: "No account with this email. Check spelling or ask admin to add staff." },
    { status: 401 }
  );
}