import type { SupabaseClient } from "@supabase/supabase-js";

export type InvoiceCartSnapshotMeta = {
  restaurant_order_status?: string | null;
  order_number?: string | null;
};

export type InvoiceCartSnapshot = {
  items: any[] | null;
  meta?: InvoiceCartSnapshotMeta;
};

/** Load invoice line items + restaurant meta for POS cart baseline sync. */
export async function fetchInvoiceCartSnapshot(
  supabase: SupabaseClient,
  invoiceId: string
): Promise<InvoiceCartSnapshot | null> {
  try {
    const { data: invData, error } = await supabase
      .from("invoices")
      .select(
        `
        restaurant_order_status,
        order_number,
        invoice_items (
          id,
          product_id,
          quantity,
          unit_price,
          packing_name,
          custom_name,
          menu_size_id,
          products ( name, purchase_price_single )
        )
      `
      )
      .eq("id", invoiceId)
      .maybeSingle();

    if (!error && invData && Array.isArray(invData.invoice_items)) {
      return {
        items: invData.invoice_items,
        meta: invData,
      };
    }
  } catch (err: unknown) {
    console.warn("fetchInvoiceCartSnapshot nested:", err);
  }

  try {
    const [{ data: items, error: itemsErr }, { data: invMeta }] = await Promise.all([
      supabase
        .from("invoice_items")
        .select(
          "id, product_id, quantity, unit_price, packing_name, custom_name, menu_size_id, products ( name, purchase_price_single )"
        )
        .eq("invoice_id", invoiceId),
      supabase
        .from("invoices")
        .select("restaurant_order_status, order_number")
        .eq("id", invoiceId)
        .maybeSingle(),
    ]);
    if (!itemsErr && items) {
      return { items, meta: invMeta || undefined };
    }
  } catch (err: unknown) {
    console.warn("fetchInvoiceCartSnapshot fallback:", err);
  }
  return null;
}