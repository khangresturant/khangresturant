import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createServiceSupabaseClient } from "@/lib/supabase/server";
import { callerCanManageShopStaff } from "@/lib/auth/staff-management-auth";
import { resolveCanonicalFlame9ShopId } from "@/lib/deployment/flame9-canonical-shop";
import { formatAppError } from "@/lib/errors/format-app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function resolveTargetShopId(
  service: ReturnType<typeof createServiceSupabaseClient>,
  explicit?: string | null
): Promise<string | null> {
  const trimmed = explicit?.trim();
  if (trimmed) {
    const { data } = await service.from("shops").select("id").eq("id", trimmed).maybeSingle();
    if (data?.id) return String(data.id);
  }
  const brand = (process.env.NEXT_PUBLIC_BRAND || "").toLowerCase();
  if (brand === "flame9") {
    return resolveCanonicalFlame9ShopId(service);
  }
  return null;
}

/** Force new/edited staff onto the live restaurant shop (+ user_shops link). */
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser();
  if (authErr || !user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  let body: { userId?: string; shopId?: string; role?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  const targetUserId = body.userId?.trim();
  if (!targetUserId) {
    return NextResponse.json({ success: false, error: "userId required" }, { status: 400 });
  }

  const service = createServiceSupabaseClient();
  const shopId = await resolveTargetShopId(service, body.shopId ?? null);
  if (!shopId) {
    return NextResponse.json({ success: false, error: "Shop not found" }, { status: 404 });
  }

  const allowed = await callerCanManageShopStaff(supabase, user.id, shopId);
  if (!allowed) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const { data: existing } = await service
    .from("user_profiles")
    .select("id, role")
    .eq("id", targetUserId)
    .maybeSingle();

  if (!existing?.id) {
    return NextResponse.json({ success: false, error: "User profile not found" }, { status: 404 });
  }

  const linkRole = body.role?.trim() || existing.role || "salesman";

  const { error: profErr } = await service
    .from("user_profiles")
    .update({ shop_id: shopId })
    .eq("id", targetUserId);

  if (profErr) {
    return NextResponse.json(
      { success: false, error: formatAppError(profErr) },
      { status: 500 }
    );
  }

  const { error: linkErr } = await service.from("user_shops").upsert(
    {
      user_id: targetUserId,
      shop_id: shopId,
      role: linkRole,
    },
    { onConflict: "user_id,shop_id" }
  );

  if (linkErr) {
    return NextResponse.json(
      { success: false, error: formatAppError(linkErr) },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true, shopId, userId: targetUserId });
}