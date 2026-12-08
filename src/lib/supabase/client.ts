// =============================================================================
// ONLY NEON POSTGRESQL DATABASE IS ACTIVE. ALL OTHER DATABASES ARE DISABLED.
// =============================================================================
import { mockSupabase } from "../supabaseMock";

export function createClient() {
  // Always return the Neon database client bridge.
  // All other database clients (Supabase, SQLite, etc.) are permanently commented out and closed.
  return mockSupabase as any;
}

/*
// --- DISABLED: Supabase browser client (PostgREST) ---
import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseAnonKey, getSupabaseUrl, usesLocalDatabase } from "../config";
// ... createBrowserClient(url, key) ...
*/
