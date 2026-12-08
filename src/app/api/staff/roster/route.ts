import { NextResponse } from "next/server";
import { createServerSupabaseClient, createServiceSupabaseClient } from "@/lib/supabase/server";
import { callerCanManageShopStaff } from "@/lib/auth/staff-management-auth";
import { resolveCanonicalFlame9ShopId } from "@/lib/deployment/flame9-canonical-shop";
import { loadFlame9StaffRoster } from "@/lib/auth/flame9-staff-roster";
import { formatAppError } from "@/lib/errors/format-app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isFlame9Server(): boolean {
  return (process.env.NEXT_PUBLIC_BRAND || "").toLowerCase() === "flame9";
}

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser();
  if (authErr || !user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const service = createServiceSupabaseClient();
  let shopId: string | null = null;

  if (isFlame9Server()) {
    shopId = await resolveCanonicalFlame9ShopId(service);
  } else {
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("shop_id")
      .eq("id", user.id)
      .maybeSingle();
    shopId = profile?.shop_id ? String(profile.shop_id) : null;
  }

  if (!shopId) {
    return NextResponse.json({ success: false, error: "Shop not found" }, { status: 404 });
  }

  const allowed = await callerCanManageShopStaff(supabase, user.id, shopId);
  if (!allowed) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    if (isFlame9Server()) {
      const { shopId: rosterShopId, staff } = await loadFlame9StaffRoster(service);
      return NextResponse.json({
        success: true,
        shopId: rosterShopId,
        staff,
      });
    }

    const { data: byProfileShop, error } = await service
      .from("user_profiles")
      .select("*")
      .eq("shop_id", shopId)
      .order("name", { ascending: true });

    if (error) {
      return NextResponse.json(
        { success: false, error: formatAppError(error) },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      shopId,
      staff: byProfileShop ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: formatAppError(err) },
      { status: 500 }
    );
  }
}