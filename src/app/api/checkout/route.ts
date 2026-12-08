import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, enforceApiRbacOnAccess } from "@/lib/auth/apiAuth";
import { runWithBackend } from "@/lib/database";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { posCheckoutLocal } from "@/lib/local-sqlite/pos-checkout-local";

// ─── POST /api/checkout ───────────────────────────────────────────────────────
// Atomically creates invoice + items + stock_movements + credit update
// via a single PostgreSQL stored procedure (atomic_pos_checkout).
// All-or-nothing: if any part fails, the full transaction is rolled back.

export async function POST(req: NextRequest) {
  const timestamp = new Date().toISOString();

  const auth = await requireApiUser();
  if (!auth.ok) {
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: { code: "UNAUTHORIZED", message: "Authentication required." },
        timestamp,
      },
      { status: 401 }
    );
  }
  const rbacBlock = enforceApiRbacOnAccess(
    auth.ctx,
    new URL(req.url).pathname,
    req.method
  );
  if (rbacBlock) return rbacBlock;

  const supabase = await createServerSupabaseClient();

  const user = auth.ctx.user;

  const shopId = auth.ctx.shopId || user.app_metadata?.shop_id;
  if (!shopId) {
    return NextResponse.json(
      { success: false, data: null, error: { code: "MISSING_TENANT_ID", message: "No shop assignment on user." }, timestamp },
      { status: 400 }
    );
  }

  // ── Parse & validate body ─────────────────────────────────────────────────
  let invoice: any, items: any[], payment: any;
  try {
    const body = await req.json();
    invoice = body.invoice;
    items   = body.items;
    payment = body.payment;

    if (!invoice?.id || !Array.isArray(items) || items.length === 0) {
      throw new Error("Missing invoice, items, or payment fields.");
    }
  } catch (e: any) {
    return NextResponse.json(
      { success: false, data: null, error: { code: "INVALID_PAYLOAD", message: e.message }, timestamp },
      { status: 400 }
    );
  }

  // Force server-side tenant scope
  invoice.shop_id = shopId;

  let rpcData: { invoice_id?: string; status?: string } | null = null;

  try {
    rpcData = await runWithBackend({
      local: () => {
        const local = posCheckoutLocal({ invoice, items, payment });
        return { invoice_id: local.invoice_id, status: local.status };
      },
      cloud: async () => {
        const { data, error: rpcError } = await supabase.rpc("atomic_pos_checkout", {
          p_invoice: invoice,
          p_items: items,
          p_payment: payment,
        });
        if (rpcError) throw rpcError;
        return data as { invoice_id?: string; status?: string } | null;
      },
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Checkout failed";
    const code = msg.startsWith("INSUFFICIENT_STOCK") ? "INSUFFICIENT_STOCK" : "CHECKOUT_FAILED";
    return NextResponse.json(
      { success: false, data: null, error: { code, message: msg }, timestamp },
      { status: 422 }
    );
  }

  const failedRpc = rpcData as { status?: string; error?: string } | null;
  if (failedRpc?.status === "failed") {
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: {
          code: "CHECKOUT_RPC_FAILED",
          message: failedRpc.error || "Unknown RPC error.",
        },
        timestamp,
      },
      { status: 422 }
    );
  }

  // ── Optional: register with FBR if credentials are configured ────────────
  let fbrQrCode: string | null = null;
  if (process.env.FBR_POS_ID && process.env.FBR_AUTH_TOKEN) {
    try {
      const fbrRes = await fetch(
        `${req.nextUrl.origin}/api/fbr`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: req.headers.get("cookie") || "" },
          body: JSON.stringify({
            invoiceNumber: invoice.id,
            invoiceDate:   new Date().toISOString(),
            totalAmount:   invoice.total_amount,
            totalTaxAmount: invoice.tax_amount || 0,
            items: items.map((i: any) => ({
              itemCode:    i.product_id,
              itemName:    i.name || "Item",
              quantity:    i.quantity,
              pcPrice:     i.unit_price,
              totalAmount: i.quantity * i.unit_price,
              taxRate:     0,
              taxAmount:   0,
            })),
          }),
        }
      );
      const fbrJson = await fbrRes.json();
      fbrQrCode = fbrJson?.data?.qrCodeUrl || null;
    } catch {
      // FBR failure is non-blocking — invoice is already committed
    }
  }

  return NextResponse.json({
    success: true,
    data: {
      invoice_id: rpcData?.invoice_id || invoice.id,
      fbr_qr_code: fbrQrCode,
    },
    error: null,
    timestamp,
  });
}
