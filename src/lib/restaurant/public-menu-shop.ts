import type { SupabaseClient } from "@supabase/supabase-js";
import { FLAME9_LOCAL_SHOP_ID } from "@/lib/local-sqlite/seed-data";
import { usesLocalDatabase } from "@/lib/config";

/** Single-shop QR menu — no ?shop= in URL when local / one tenant. */
export async function resolvePublicMenuShopId(
  supabase: SupabaseClient,
  explicit: string | null | undefined
): Promise<string> {
  const trimmed = explicit?.trim();
  if (trimmed) return trimmed;

  const fromEnv =
    process.env.PUBLIC_MENU_SHOP_ID?.trim() ||
    process.env.NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID?.trim();
  if (fromEnv) return fromEnv;

  if (usesLocalDatabase()) {
    const { data } = await supabase
      .from("shops")
      .select("id")
      .eq("id", FLAME9_LOCAL_SHOP_ID)
      .maybeSingle();
    if (data?.id) return String(data.id);
  }

  const { data: shops } = await supabase
    .from("shops")
    .select("id")
    .order("name", { ascending: true })
    .limit(2);

  if (!shops?.length) {
    throw new Error("No restaurant shop found for menu.");
  }
  if (shops.length === 1) return String(shops[0].id);
  return String(shops[0].id);
}