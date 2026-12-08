/**
 * Self-hosted GoTrue admin API (service role). Passwords set here always match login.
 */

function gotrueBaseUrl(): string {
  const internal = process.env.SUPABASE_INTERNAL_URL?.trim();
  if (internal) {
    return `${internal.replace(/\/$/, "")}/auth/v1`;
  }
  const publicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  if (!publicUrl) throw new Error("SUPABASE URL not configured");
  const base = publicUrl.replace(/\/$/, "");
  return base.endsWith("/auth/v1") ? base : `${base}/auth/v1`;
}

function serviceRoleKey(): string {
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ""
  ).trim();
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY not configured");
  return key;
}

function adminHeaders(): Record<string, string> {
  const key = serviceRoleKey();
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
}

export type GotrueAdminUser = {
  id?: string;
  aud?: string;
  email?: string;
  identities?: unknown[];
};

export async function gotrueAdminGetUser(userId: string): Promise<GotrueAdminUser | null> {
  const url = `${gotrueBaseUrl()}/admin/users/${userId}`;
  const res = await fetch(url, { headers: adminHeaders() });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GoTrue admin get user failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return (await res.json()) as GotrueAdminUser;
}

export async function gotrueAdminDeleteUser(userId: string): Promise<void> {
  const url = `${gotrueBaseUrl()}/admin/users/${userId}`;
  const res = await fetch(url, { method: "DELETE", headers: adminHeaders() });
  if (!res.ok && res.status !== 404) {
    const text = await res.text();
    throw new Error(`GoTrue admin delete user failed (${res.status}): ${text.slice(0, 300)}`);
  }
}

export async function gotrueAdminUpdateUserPassword(
  userId: string,
  password: string
): Promise<void> {
  const url = `${gotrueBaseUrl()}/admin/users/${userId}`;
  const res = await fetch(url, {
    method: "PUT",
    headers: adminHeaders(),
    body: JSON.stringify({
      password,
      email_confirm: true,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GoTrue admin password update failed (${res.status}): ${text.slice(0, 300)}`);
  }
}

export async function gotrueAdminCreateEmailUser(opts: {
  email: string;
  password: string;
  userId?: string;
  userMetadata?: Record<string, unknown>;
}): Promise<string> {
  const url = `${gotrueBaseUrl()}/admin/users`;
  const body: Record<string, unknown> = {
    email: opts.email.trim().toLowerCase(),
    password: opts.password,
    email_confirm: true,
    user_metadata: opts.userMetadata ?? {},
  };
  if (opts.userId) body.id = opts.userId;

  const res = await fetch(url, {
    method: "POST",
    headers: adminHeaders(),
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`GoTrue admin create user failed (${res.status}): ${text.slice(0, 300)}`);
  }
  let json: { id?: string };
  try {
    json = JSON.parse(text) as { id?: string };
  } catch {
    throw new Error("GoTrue admin create user returned invalid JSON");
  }
  if (!json.id) throw new Error("GoTrue admin create user missing id");
  return json.id;
}

/**
 * SQL create_staff_user sets aud=authenticated (breaks password login). Recreate via GoTrue when needed.
 */
export async function gotrueAdminSyncStaffCredentials(opts: {
  userId: string;
  email: string;
  password: string;
  userMetadata?: Record<string, unknown>;
}): Promise<"updated" | "recreated"> {
  const email = opts.email.trim().toLowerCase();
  const existing = await gotrueAdminGetUser(opts.userId);
  const brokenAud = existing?.aud === "authenticated";

  if (!existing || brokenAud) {
    if (existing) {
      await gotrueAdminDeleteUser(opts.userId);
    }
    await gotrueAdminCreateEmailUser({
      userId: opts.userId,
      email,
      password: opts.password,
      userMetadata: opts.userMetadata ?? { email },
    });
    return "recreated";
  }

  await gotrueAdminUpdateUserPassword(opts.userId, opts.password);
  return "updated";
}