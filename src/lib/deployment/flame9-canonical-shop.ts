import type { SupabaseClient } from "@supabase/supabase-js";
import { getFlame9MenuShopId } from "@/lib/config";

/** The one Flame 9 restaurant shop in Postgres (never SaaS platform shop). */
export async function resolveCanonicalFlame9ShopId(
  supabase: SupabaseClient
): Promise<string | null> {
  const menuId = getFlame9MenuShopId();
  if (menuId) {
    const { data } = await supabase
      .from("shops")
      .select("id, industry_type")
      .eq("id", menuId)
      .maybeSingle();
    if (data?.id && String(data.industry_type || "").toLowerCase() === "restaurant") {
      return String(data.id);
    }
  }

  const { data: restaurant } = await supabase
    .from("shops")
    .select("id")
    .eq("industry_type", "restaurant")
    .order("name", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (restaurant?.id) return String(restaurant.id);

  const { data: named } = await supabase
    .from("shops")
    .select("id, name")
    .ilike("name", "%flame%")
    .order("name", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (named?.id) return String(named.id);

  const { data: anyShop } = await supabase
    .from("shops")
    .select("id")
    .neq("id", process.env.NEXT_PUBLIC_PLATFORM_SHOP_ID || "00000000-0000-0000-0000-000000000000")
    .order("name", { ascending: true })
    .limit(1)
    .maybeSingle();

  return anyShop?.id ? String(anyShop.id) : null;
}

/** Client Flame 9: staff use profile shop; owner uses menu shop env when set. */
export function resolveFlame9EffectiveShopId(opts: {
  isSuperAdmin: boolean;
  profileShopId: string | null | undefined;
  configuredTenantId: string | null | undefined;
  activeShopPref: string | null | undefined;
}): string | null {
  const profile = opts.profileShopId?.trim() || null;
  const tenant = opts.configuredTenantId?.trim() || null;
  const pref = opts.activeShopPref?.trim() || null;

  if (!opts.isSuperAdmin) {
    return profile || tenant || pref || null;
  }
  return tenant || profile || pref || null;
}