import type { SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "crypto";
import {
  gotrueAdminCreateEmailUser,
  gotrueAdminDeleteUser,
} from "@/lib/auth/gotrue-admin";
import { ensureStaffEmailIdentityRpc } from "@/lib/auth/ensure-staff-email-identity";
import { formatAppError } from "@/lib/errors/format-app-error";

export type ProvisionStaffInput = {
  shopId: string;
  email: string;
  password: string;
  name: string;
  role: string;
  permissions: Record<string, unknown>;
  phone?: string | null;
};

/** GoTrue + user_profiles + user_shops — no create_staff_user RPC (avoids shop/RLS drift). */
export async function provisionStaffUser(
  service: SupabaseClient,
  input: ProvisionStaffInput
): Promise<string> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const shopId = input.shopId.trim();
  if (!email || !input.password || !name || !shopId) {
    throw new Error("Email, password, name and shop are required");
  }

  const { data: existingProfile } = await service
    .from("user_profiles")
    .select("id, email")
    .ilike("email", email)
    .maybeSingle();

  if (existingProfile?.id) {
    throw new Error("A user with this email already exists");
  }

  const userId = randomUUID();

  await gotrueAdminCreateEmailUser({
    userId,
    email,
    password: input.password,
    userMetadata: { name, email },
  });

  const { error: profileErr } = await service.from("user_profiles").insert({
    id: userId,
    shop_id: shopId,
    role: input.role,
    name,
    email,
    phone: input.phone?.trim() || null,
    permissions: input.permissions,
  });

  if (profileErr) {
    try {
      await gotrueAdminDeleteUser(userId);
    } catch {
      /* cleanup best-effort */
    }
    throw new Error(formatAppError(profileErr));
  }

  const { error: linkErr } = await service.from("user_shops").upsert(
    {
      user_id: userId,
      shop_id: shopId,
      role: input.role || "staff",
    },
    { onConflict: "user_id,shop_id" }
  );

  if (linkErr) {
    throw new Error(formatAppError(linkErr));
  }

  await ensureStaffEmailIdentityRpc(userId, email);

  return userId;
}