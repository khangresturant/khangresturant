import { NextRequest, NextResponse } from "next/server";
import { createServiceSupabaseClient } from "@/lib/supabase/server";
import { buildPublicRestaurantMenu } from "@/lib/restaurant/public-menu-snapshot";
import { resolvePublicMenuShopId } from "@/lib/restaurant/public-menu-shop";

export const runtime = "nodejs";

/** Read-only menu for QR guests — no auth, no ordering. */
export async function GET(request: NextRequest) {
  try {
    const supabase = createServiceSupabaseClient();
    const shopId = await resolvePublicMenuShopId(
      supabase,
      request.nextUrl.searchParams.get("shop")
    );
    const payload = await buildPublicRestaurantMenu(supabase, shopId);
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Menu load failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}