import "server-only";
import { readTableRows, writeTableRows } from "@/lib/local-sqlite/database";
import { ensureTableSeeded } from "@/lib/local-sqlite/seed";

function tableRows(tableName: string): Record<string, unknown>[] {
  ensureTableSeeded(tableName);
  return readTableRows(tableName) as Record<string, unknown>[];
}

function writeTable(tableName: string, rows: Record<string, unknown>[]): void {
  writeTableRows(tableName, rows);
}

export function voidInvoiceLocal(
  invoiceId: string,
  reason: string
): { invoice_id: string; voided: boolean; already_voided?: boolean } {
  const invoices = tableRows("invoices");
  const idx = invoices.findIndex((r) => r.id === invoiceId);
  if (idx < 0) throw new Error("INVOICE_NOT_FOUND");

  const inv = invoices[idx];
  if (inv.is_voided === true) {
    return { invoice_id: invoiceId, voided: false, already_voided: true };
  }

  const items = tableRows("invoice_items").filter(
    (r) => r.invoice_id === invoiceId
  );
  const products = tableRows("products");
  for (const item of items) {
    const pid = item.product_id as string | undefined;
    if (!pid) continue;
    const qty = Number(item.quantity ?? 0);
    if (qty <= 0) continue;
    const pIdx = products.findIndex((p) => p.id === pid);
    if (pIdx < 0) continue;
    products[pIdx] = {
      ...products[pIdx],
      current_stock: Number(products[pIdx].current_stock ?? 0) + qty,
    };
  }
  writeTable("products", products);

  invoices[idx] = {
    ...inv,
    is_voided: true,
    status: "voided",
    remarks: [inv.remarks, `Void: ${reason}`].filter(Boolean).join(" | "),
    updated_at: new Date().toISOString(),
  };
  writeTable("invoices", invoices);

  return { invoice_id: invoiceId, voided: true };
}