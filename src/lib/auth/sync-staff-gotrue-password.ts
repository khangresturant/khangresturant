/** After staff RPC, push password through GoTrue admin so login always works. */
export async function syncStaffGotruePassword(opts: {
  userId: string;
  email: string;
  password: string;
  name?: string;
  createIfMissing?: boolean;
}): Promise<void> {
  const res = await fetch("/api/staff/sync-gotrue-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      userId: opts.userId,
      email: opts.email.trim().toLowerCase(),
      password: opts.password,
      name: opts.name,
      createIfMissing: opts.createIfMissing ?? true,
    }),
  });
  let json: { success?: boolean; error?: string };
  try {
    json = (await res.json()) as typeof json;
  } catch {
    throw new Error(`Auth sync failed (HTTP ${res.status})`);
  }
  if (!res.ok || !json.success) {
    throw new Error(json.error || `Auth sync failed (HTTP ${res.status})`);
  }
}