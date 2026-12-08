import { NextResponse } from "next/server";
import { createServerSupabaseClient, createServiceSupabaseClient } from "@/lib/supabase/server";
import { isSuperAdmin } from "@/lib/auth/roles";
import { resolveCanonicalFlame9ShopId } from "@/lib/deployment/flame9-canonical-shop";
import { formatAppError } from "@/lib/errors/format-app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One-click: move all staff onto the single Flame 9 restaurant shop. */
export async function POST() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser();
  if (authErr || !user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const { data: caller } = await supabase
    .from("user_profiles")
    .select("role, email")
    .eq("id", user.id)
    .maybeSingle();

  if (!isSuperAdmin({ role: caller?.role, email: caller?.email ?? user.email })) {
    return NextResponse.json({ success: false, error: "Superadmin only" }, { status: 403 });
  }

  const service = createServiceSupabaseClient();
  const shopId = await resolveCanonicalFlame9ShopId(service);
  if (!shopId) {
    return NextResponse.json({ success: false, error: "Restaurant shop not found" }, { status: 404 });
  }

  const { data: staffRows, error: listErr } = await service
    .from("user_profiles")
    .select("id, role, shop_id");

  if (listErr) {
    return NextResponse.json({ success: false, error: formatAppError(listErr) }, { status: 500 });
  }

  let fixed = 0;
  for (const row of staffRows ?? []) {
    const role = String(row.role || "").toLowerCase();
    if (role === "superadmin" || role === "saasadmin") continue;
    if (row.shop_id === shopId) continue;
    const { error: upErr } = await service
      .from("user_profiles")
      .update({ shop_id: shopId })
      .eq("id", row.id);
    if (upErr) continue;
    await service.from("user_shops").upsert(
      { user_id: row.id, shop_id: shopId, role: row.role || "staff" },
      { onConflict: "user_id,shop_id" }
    );
    fixed += 1;
  }

  return NextResponse.json({ success: true, shopId, fixed });
}