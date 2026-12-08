import { NextResponse } from "next/server";
import { createServiceSupabaseClient } from "@/lib/supabase/server";
import { resolveCanonicalFlame9ShopId } from "@/lib/deployment/flame9-canonical-shop";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = createServiceSupabaseClient();
    const id = await resolveCanonicalFlame9ShopId(supabase);
    if (!id) {
      return NextResponse.json({ error: "No shop in server database" }, { status: 404 });
    }
    const { data: shop } = await supabase
      .from("shops")
      .select("id, name, industry_type")
      .eq("id", id)
      .maybeSingle();
    return NextResponse.json({
      id,
      name: shop?.name ?? "Shop",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Shop lookup failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}