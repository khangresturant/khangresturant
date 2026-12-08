import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function adminRpcClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ""
  ).trim();
  if (!url || !key) {
    throw new Error("Supabase service role not configured for staff identity repair");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** GoTrue login needs auth.identities row (provider=email). */
export async function ensureStaffEmailIdentityRpc(
  userId: string,
  email: string
): Promise<void> {
  const em = email.trim().toLowerCase();
  if (!userId || !em || em.includes("@shop.local")) return;

  const supabase = adminRpcClient();
  const { error } = await supabase.rpc("hx_ensure_staff_email_identity", {
    p_user_id: userId,
    p_email: em,
  });
  if (error) {
    throw new Error(error.message || "Failed to ensure staff email identity");
  }
}