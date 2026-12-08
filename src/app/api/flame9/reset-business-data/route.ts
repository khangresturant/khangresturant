import { NextResponse } from "next/server";
import { createServerSupabaseClient, createServiceSupabaseClient } from "@/lib/supabase/server";
import { isSuperAdmin } from "@/lib/auth/roles";
import { resolveCanonicalFlame9ShopId } from "@/lib/deployment/flame9-canonical-shop";
import { formatAppError } from "@/lib/errors/format-app-error";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONFIRM_PHRASE = "YES_RESET_FLAME9";

/**
 * Superadmin: wipe sales, receipts, stock qty, journals, khata balances for Flame 9 shop.
 * Products / menu / staff are kept.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { confirm?: string };
  if (body.confirm !== CONFIRM_PHRASE) {
    return NextResponse.json(
      {
        success: false,
        error: `Send JSON { "confirm": "${CONFIRM_PHRASE}" } to run wipe.`,
      },
      { status: 400 }
    );
  }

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

  const platform = process.env.NEXT_PUBLIC_PLATFORM_SHOP_ID?.trim();
  if (platform && shopId === platform) {
    return NextResponse.json({ success: false, error: "Refusing platform shop" }, { status: 400 });
  }

  const { data, error } = await service.rpc("flame9_reset_business_data", {
    p_shop_id: shopId,
  });

  if (error) {
    const msg = formatAppError(error);
    if (/does not exist/i.test(msg)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "DB function missing — run migration 20261225_flame9_reset_business_data.sql on Postgres first.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }

  return NextResponse.json({ success: true, shopId, summary: data });
}