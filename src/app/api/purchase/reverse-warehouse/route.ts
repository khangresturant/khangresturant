import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { usesLocalDatabase } from "@/lib/config";
import { reverseWarehouseStockForPurchaseOrder } from "@/lib/warehouse/ingredient-warehouse";

function ok(data: object, status = 200) {
  return NextResponse.json(
    { success: true, data, timestamp: new Date().toISOString() },
    { status }
  );
}

function err(message: string, code: string, status = 400) {
  return NextResponse.json({ success: false, error: { message, code } }, { status });
}

/** POST — reverse godown/kitchen bin qty for a PO (call after void). */
export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return err("Unauthorized", "UNAUTHORIZED", 401);
  }

  let body: { shop_id?: string; purchase_order_id?: string };
  try {
    body = await req.json();
  } catch {
    return err("Invalid JSON body", "INVALID_JSON", 400);
  }

  if (!body.shop_id || !body.purchase_order_id) {
    return err("shop_id and purchase_order_id are required", "MISSING_FIELDS", 400);
  }

  if (usesLocalDatabase()) {
    return ok({ skipped: true, reason: "local_db" });
  }

  try {
    await reverseWarehouseStockForPurchaseOrder(
      supabase,
      body.shop_id,
      body.purchase_order_id
    );
    return ok({ reversed: true });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "reverse warehouse failed";
    console.error("[/api/purchase/reverse-warehouse]", msg);
    return err(msg, "REVERSE_FAILED", 500);
  }
}