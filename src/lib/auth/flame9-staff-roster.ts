import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveCanonicalFlame9ShopId } from "@/lib/deployment/flame9-canonical-shop";
import { getPlatformShopId } from "@/lib/config";

type ProfileRow = Record<string, unknown> & {
  id?: string;
  shop_id?: string | null;
  role?: string | null;
  name?: string | null;
};

/** Everyone who belongs to the one Flame 9 business shop (including misplaced platform shop_id). */
export async function loadFlame9StaffRoster(
  service: SupabaseClient
): Promise<{ shopId: string; staff: ProfileRow[] }> {
  const shopId = await resolveCanonicalFlame9ShopId(service);
  if (!shopId) {
    throw new Error("Restaurant shop not found in database");
  }

  const platformId = getPlatformShopId();

  const { data: links, error: linkErr } = await service
    .from("user_shops")
    .select("user_id")
    .eq("shop_id", shopId);

  if (linkErr) throw linkErr;

  const linkedIds = new Set((links ?? []).map((r) => String(r.user_id)));

  const { data: profiles, error: profErr } = await service
    .from("user_profiles")
    .select("*")
    .order("name", { ascending: true });

  if (profErr) throw profErr;

  const staff = (profiles ?? []).filter((row) => {
    const p = row as ProfileRow;
    const id = String(p.id ?? "");
    const role = String(p.role ?? "").toLowerCase();
    if (role === "saasadmin") return false;
    if (linkedIds.has(id)) return true;
    if (String(p.shop_id ?? "") === shopId) return true;
    if (platformId && String(p.shop_id ?? "") === platformId) return true;
    return false;
  }) as ProfileRow[];

  staff.sort((a, b) =>
    String(a.name ?? "").localeCompare(String(b.name ?? ""))
  );

  return { shopId, staff };
}