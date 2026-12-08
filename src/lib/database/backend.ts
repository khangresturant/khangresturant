/**
 * Single switch: Supabase (cloud) vs local SQLite.
 *
 * ENV (one place):
 *   NEXT_PUBLIC_USE_LOCAL_SQLITE=true  → local file DB + mock Supabase API
 *   NEXT_PUBLIC_USE_LOCAL_SQLITE=false + SUPABASE URL/KEY → cloud
 *
 * App code should NOT read those env vars directly — use getDatabaseBackend() / usesLocalDatabase().
 * Full rules: docs/DATABASE_BACKEND.md
 */

import {
  isLocalSqliteEnabled,
  isMockSupabaseEnabled,
  usesLocalDatabase,
} from "@/lib/config";

export type DatabaseBackend = "local-sqlite" | "supabase-cloud";

/** Which physical backend is active right now. */
export function getDatabaseBackend(): DatabaseBackend {
  return usesLocalDatabase() ? "local-sqlite" : "supabase-cloud";
}

/** Human-readable label for logs / settings UI. */
export function describeDatabaseBackend(): string {
  if (getDatabaseBackend() === "supabase-cloud") return "Supabase (Postgres + PostgREST)";
  const bits: string[] = [];
  if (isLocalSqliteEnabled()) bits.push("better-sqlite3 file");
  if (isMockSupabaseEnabled()) bits.push("NEXT_PUBLIC_USE_MOCK");
  return `Local SQLite${bits.length ? ` [${bits.join(", ")}]` : ""}`;
}

/** Prefer this over scattering `usesLocalDatabase()` in new code (same boolean, clearer name). */
export function isLocalBackend(): boolean {
  return usesLocalDatabase();
}

export function isCloudBackend(): boolean {
  return !usesLocalDatabase();
}

/**
 * Server routes / server actions: one branch for local, one for cloud.
 *
 * @example
 * const result = await runWithBackend({
 *   local: () => posCheckoutLocal(payload),
 *   cloud: async () => {
 *     const { data, error } = await supabase.rpc("atomic_pos_checkout", { ... });
 *     if (error) throw error;
 *     return data;
 *   },
 * });
 */
export async function runWithBackend<T>(handlers: {
  local: () => T | Promise<T>;
  cloud: () => T | Promise<T>;
}): Promise<T> {
  if (usesLocalDatabase()) {
    return await handlers.local();
  }
  return await handlers.cloud();
}

export function runWithBackendSync<T>(handlers: {
  local: () => T;
  cloud: () => T;
}): T {
  if (usesLocalDatabase()) {
    return handlers.local();
  }
  return handlers.cloud();
}