import type { SupabaseClient } from "@supabase/supabase-js";
import { isSuperAdmin } from "@/lib/auth/roles";
import type { PanelAccess } from "@/lib/auth/rbac";
import { normalizePanelAccess } from "@/lib/auth/rbac";

type StaffPanelsRaw = Record<string, boolean | Partial<PanelAccess> | null | undefined>;

function hasStaffManagePermission(panels: StaffPanelsRaw | undefined): boolean {
  if (!panels) return false;
  const raw = panels.staff;
  if (raw === true) return true;
  const pa = normalizePanelAccess(raw);
  return pa.write || pa.edit;
}

/** Same rules as Staff page + create_staff_user RPC (superadmin or same-shop staff write/edit). */
export async function callerCanManageShopStaff(
  supabase: SupabaseClient,
  callerUserId: string,
  targetShopId: string | null | undefined
): Promise<boolean> {
  if (!targetShopId) return false;

  const { data: profile, error } = await supabase
    .from("user_profiles")
    .select("role, shop_id, permissions, email")
    .eq("id", callerUserId)
    .maybeSingle();

  if (error || !profile) return false;

  if (isSuperAdmin({ role: profile.role, email: profile.email })) return true;

  const panels = profile.permissions?.panels as StaffPanelsRaw | undefined;
  const canManage = hasStaffManagePermission(panels);
  if (!canManage) return false;

  if (profile.shop_id === targetShopId) return true;

  const { data: link } = await supabase
    .from("user_shops")
    .select("shop_id")
    .eq("user_id", callerUserId)
    .eq("shop_id", targetShopId)
    .maybeSingle();

  return Boolean(link?.shop_id);
}