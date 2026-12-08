import "server-only";
import { readTableRows, writeTableRows } from "@/lib/local-sqlite/database";
import { ensureTableSeeded } from "@/lib/local-sqlite/seed";
import type { PosCheckoutItem, PosCheckoutInvoice, PosCheckoutPayment } from "@/lib/money/types";

function tableRows(tableName: string): Record<string, unknown>[] {
  ensureTableSeeded(tableName);
  return readTableRows(tableName) as Record<string, unknown>[];
}

function writeTable(tableName: string, rows: Record<string, unknown>[]): void {
  writeTableRows(tableName, rows);
}

/** Simplified POS checkout for local SQLite (no Postgres RPC). */
export function posCheckoutLocal(opts: {
  invoice: PosCheckoutInvoice;
  items: PosCheckoutItem[];
  payment: PosCheckoutPayment;
}): { invoice_id: string; status: string } {
  const inv = opts.invoice;
  const shopId = inv.shop_id;
  if (!shopId || !inv.id) throw new Error("invoice shop_id and id required");

  const invoices = tableRows("invoices");
  if (invoices.some((r) => r.id === inv.id && !r.is_voided)) {
    return { invoice_id: inv.id, status: "completed" };
  }

  const products = tableRows("products");
  for (const item of opts.items) {
    const pid = item.product_id;
    if (!pid) continue;
    const deduct = Number(item.stock_qty ?? item.quantity ?? 0);
    if (deduct <= 0) continue;
    const idx = products.findIndex((p) => p.id === pid);
    if (idx < 0) continue;
    const current = Number(products[idx].current_stock ?? 0);
    if (current < deduct - 1e-9) {
      throw new Error(`INSUFFICIENT_STOCK: ${products[idx].name ?? pid}`);
    }
    products[idx] = {
      ...products[idx],
      current_stock: Math.max(0, current - deduct),
    };
  }
  writeTable("products", products);

  const invoiceRow = {
    id: inv.id,
    shop_id: shopId,
    party_id: inv.party_id ?? null,
    total_amount: Number(inv.total_amount ?? 0),
    discount_amount: Number(inv.discount_amount ?? 0),
    tax_amount: Number(inv.tax_amount ?? 0),
    payment_mode: inv.payment_mode ?? "cash",
    register_session_id: inv.register_session_id ?? null,
    account_id: inv.account_id ?? null,
    remarks: inv.remarks ?? null,
    status: inv.status ?? "completed",
    is_voided: false,
    created_at: new Date().toISOString(),
  };
  invoices.push(invoiceRow);
  writeTable("invoices", invoices);

  const invoiceItems = tableRows("invoice_items");
  for (const item of opts.items) {
    invoiceItems.push({
      id: `ii-${inv.id}-${Math.random().toString(36).slice(2, 9)}`,
      invoice_id: inv.id,
      shop_id: shopId,
      product_id: item.product_id ?? null,
      custom_name: item.custom_name ?? null,
      quantity: Number(item.quantity ?? 0),
      unit_price: Number(item.unit_price ?? 0),
      subtotal: Number(item.subtotal ?? 0),
      packing_name: item.packing_name ?? null,
      created_at: new Date().toISOString(),
    });
  }
  writeTable("invoice_items", invoiceItems);

  const paid = Number(opts.payment.cash_amount ?? 0);
  const accountId = inv.account_id;
  if (paid > 0 && accountId) {
    const accounts = tableRows("cash_accounts");
    const next = accounts.map((a) => {
      if (a.id !== accountId) return a;
      return {
        ...a,
        current_balance: Number(a.current_balance ?? 0) + paid,
      };
    });
    writeTable("cash_accounts", next);
  }

  return { invoice_id: inv.id, status: "completed" };
}