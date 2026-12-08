import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createServiceSupabaseClient } from "@/lib/supabase/server";
import { callerCanManageShopStaff } from "@/lib/auth/staff-management-auth";
import { resolveCanonicalFlame9ShopId } from "@/lib/deployment/flame9-canonical-shop";
import { provisionStaffUser } from "@/lib/auth/provision-staff-user";
import { formatAppError } from "@/lib/errors/format-app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser();
  if (authErr || !user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    email?: string;
    password?: string;
    name?: string;
    role?: string;
    phone?: string | null;
    permissions?: Record<string, unknown>;
    shopId?: string;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  const name = (body.name ?? "").trim();
  const role = (body.role ?? "salesman").trim() || "salesman";

  if (!email || password.length < 4 || !name) {
    return NextResponse.json(
      { success: false, error: "Name, email and password (min 4 chars) required" },
      { status: 400 }
    );
  }

  const service = createServiceSupabaseClient();
  const brand = (process.env.NEXT_PUBLIC_BRAND || "").toLowerCase();
  let shopId = body.shopId?.trim() || "";

  if (brand === "flame9" || !shopId) {
    const canonical = await resolveCanonicalFlame9ShopId(service);
    if (canonical) shopId = canonical;
  }

  if (!shopId) {
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("shop_id")
      .eq("id", user.id)
      .maybeSingle();
    shopId = profile?.shop_id ? String(profile.shop_id) : "";
  }

  if (!shopId) {
    return NextResponse.json({ success: false, error: "Shop not found" }, { status: 404 });
  }

  const allowed = await callerCanManageShopStaff(supabase, user.id, shopId);
  if (!allowed) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const userId = await provisionStaffUser(service, {
      shopId,
      email,
      password,
      name,
      role,
      phone: body.phone ?? null,
      permissions: body.permissions ?? {},
    });

    return NextResponse.json({ success: true, userId, shopId });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: formatAppError(err) },
      { status: 500 }
    );
  }
}