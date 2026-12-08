import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { usesLocalDatabase } from "@/lib/config";
import { parseLocalAuthFromCookies } from "@/lib/local-sqlite/local-auth";
import { createLocalServerClient } from "@/lib/local-sqlite/server-client";

/**
 * Browser session cookies use `sb-<host-first-label>-auth-token` from NEXT_PUBLIC_SUPABASE_URL
 * (e.g. flame9.falconswift.online → sb-flame9-auth-token). Kong/internal URL alone would use sb-kong-*.
 */
export function supabaseAuthCookieStorageKey(): string | undefined {
  const publicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!publicUrl) return undefined;
  try {
    const host = new URL(publicUrl.replace(/\/$/, "/")).hostname;
    const label = host.split(".")[0];
    if (!label) return undefined;
    return `sb-${label}-auth-token`;
  } catch {
    return undefined;
  }
}

/**
 * Supabase client for Server Components / Route Handlers.
 * Local SQLite mode uses the same mock/JSON store as the dashboard.
 */
export async function createServerSupabaseClient() {
  if (usesLocalDatabase()) {
    const cookieStore = await cookies();
    const user = parseLocalAuthFromCookies(cookieStore.getAll());
    return createLocalServerClient(user);
  }

  const cookieStore = await cookies();
  const publicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const internalUrl = process.env.SUPABASE_INTERNAL_URL?.trim();
  const url = internalUrl || publicUrl;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  const authCookieName = supabaseAuthCookieStorageKey();

  return createServerClient(url, anonKey, {
    ...(authCookieName ? { cookieOptions: { name: authCookieName } } : {}),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          /* Server Component - ignore */
        }
      },
    },
  });
}

/**
 * Service-role client (bypasses RLS). Local mode uses SQLite with admin session.
 */
export function createServiceSupabaseClient() {
  if (usesLocalDatabase()) {
    return createLocalServerClient(null);
  }

  const url =
    process.env.SUPABASE_INTERNAL_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    "";
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY
  )?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  const effectiveKey = serviceKey || anonKey;

  if (!effectiveKey || !url) {
    throw new Error(
      "Cloud Supabase is not configured. Use NEXT_PUBLIC_USE_LOCAL_SQLITE=true for offline mode."
    );
  }

  if (!serviceKey) {
    console.warn(
      "[supabase] SUPABASE_SERVICE_ROLE_KEY missing - using anon key for server client."
    );
  }

  return createServiceClient(url, effectiveKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
