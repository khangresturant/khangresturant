/**
 * Import data access from here — not from @supabase/ssr or raw env.
 *
 *   import { createClient, createServerSupabaseClient, getDatabaseBackend, runWithBackend } from "@/lib/database";
 */

export {
  getDatabaseBackend,
  describeDatabaseBackend,
  isLocalBackend,
  isCloudBackend,
  runWithBackend,
  runWithBackendSync,
  type DatabaseBackend,
} from "./backend";

export { createClient } from "@/lib/supabase/client";
export {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

export {
  isLocalSqliteEnabled,
  isMockSupabaseEnabled,
  usesLocalDatabase,
} from "@/lib/config";