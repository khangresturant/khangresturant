import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, enforceApiRbacOnAccess } from "@/lib/auth/apiAuth";
import { usesLocalDatabase } from "@/lib/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { voidInvoiceLocal } from "@/lib/local-sqlite/void-invoice-local";
import { insertLeaderNotifications } from "@/lib/notifications/service";
import { buildSaleVoidedNotification } from "@/lib/notifications/builders";

// ─── POST /api/void ───────────────────────────────────────────────────────────
// Atomically voids an invoice and reverses all stock movements.
// Calls atomic_void_invoice PostgreSQL stored procedure.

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

  // ── Parse body ────────────────────────────────────────────────────────────
  let invoiceId: string, reason: string;
  try {
    const body = await req.json();
    invoiceId = body.invoice_id;
    reason    = body.reason || "Voided by operator";
    if (!invoiceId) throw new Error("invoice_id is required.");
  } catch (e: any) {
    return NextResponse.json(
      { success: false, data: null, error: { code: "INVALID_PAYLOAD", message: e.message }, timestamp },
      { status: 400 }
    );
  }

  let rpcData: { voided?: boolean; already_voided?: boolean } | null = null;

  if (usesLocalDatabase()) {
    try {
      rpcData = voidInvoiceLocal(invoiceId, reason);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Void failed";
      const code = msg.includes("INVOICE_NOT_FOUND")
        ? "INVOICE_NOT_FOUND"
        : msg.includes("ALREADY_VOIDED")
          ? "ALREADY_VOIDED"
          : "VOID_FAILED";
      return NextResponse.json(
        { success: false, data: null, error: { code, message: msg }, timestamp },
        { status: code === "INVOICE_NOT_FOUND" ? 404 : 422 }
      );
    }
  } else {
    const { data, error: rpcError } = await supabase.rpc("atomic_void_invoice", {
      p_invoice_id: invoiceId,
      p_reason: reason,
    });

    if (rpcError) {
      const msg = rpcError.message || "";
      const code = msg.includes("INVOICE_NOT_FOUND")
        ? "INVOICE_NOT_FOUND"
        : msg.includes("ALREADY_VOIDED")
          ? "ALREADY_VOIDED"
          : "VOID_FAILED";

      return NextResponse.json(
        { success: false, data: null, error: { code, message: msg }, timestamp },
        { status: 422 }
      );
    }
    rpcData = data as typeof rpcData;
  }

  const failedRpc = rpcData as { status?: string; error?: string } | null;
  if (failedRpc?.status === "failed") {
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: {
          code: "VOID_RPC_FAILED",
          message: failedRpc.error || "Unknown RPC error.",
        },
        timestamp,
      },
      { status: 422 }
    );
  }

  try {
    const { data: invRow } = await auth.ctx.supabase
      .from("invoices")
      .select("shop_id, total_amount, invoice_number")
      .eq("id", invoiceId)
      .maybeSingle();
  const shopId = invRow?.shop_id || auth.ctx.shopId;
  if (shopId) {
    await insertLeaderNotifications(
      auth.ctx.supabase,
      buildSaleVoidedNotification({
        shopId,
        actorUserId: auth.ctx.user.id,
        invoiceId,
        totalAmount: invRow?.total_amount != null ? Number(invRow.total_amount) : undefined,
        invoiceNumber: invRow?.invoice_number ?? null,
      })
    );
  }
  } catch (notifyErr) {
    console.warn("[void] leader notification skipped:", notifyErr);
  }

  return NextResponse.json({
    success: true,
    data: { invoice_id: invoiceId, status: "voided" },
    error: null,
    timestamp,
  });
}
