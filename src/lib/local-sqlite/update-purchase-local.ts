import "server-only";
import { readTableRows, writeTableRows } from "@/lib/local-sqlite/database";
import { ensureTableSeeded } from "@/lib/local-sqlite/seed";
import {
  applyPurchaseLineStockWac,
  incomingUnitFromPurchaseItem,
  weightedAverageUnitCost,
} from "@/lib/inventory/weighted-average-cost";
import type { ReceivePurchaseItem } from "@/lib/money/types";
import type { ReceivePurchasePayload } from "@/lib/money/types";

function mockUuid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function tableRows(tableName: string): Record<string, unknown>[] {
  ensureTableSeeded(tableName);
  return readTableRows(tableName) as Record<string, unknown>[];
}

function writeTable(tableName: string, rows: Record<string, unknown>[]): void {
  writeTableRows(tableName, rows);
}

/** Undo stock/WAC from a purchase line (approximate inverse of applyPurchaseLineStockWac). */
function revertPurchaseLineStockWac(
  item: ReceivePurchaseItem,
  products: Record<string, unknown>[],
  variants: Record<string, unknown>[]
): void {
  const { effectiveQty, effectiveUnit } = incomingUnitFromPurchaseItem(item);
  if (effectiveQty <= 0) return;

  const packSize = Number(item.pack_size ?? 0);
  const isPacking = Boolean(item.is_packing) && packSize > 0;

  if (item.variant_id) {
    const vIdx = variants.findIndex((v) => v.id === item.variant_id);
    if (vIdx >= 0) {
      const v = variants[vIdx];
      const oldVarStock = Number(v.stock_quantity ?? 0);
      const oldVarPrice = Number(v.purchase_price ?? effectiveUnit);
      const newVarStock = Math.max(0, oldVarStock - effectiveQty);
      let newVarPrice = oldVarPrice;
      if (oldVarStock > effectiveQty && newVarStock > 0) {
        const totalVal = oldVarStock * oldVarPrice - effectiveQty * effectiveUnit;
        newVarPrice = totalVal / newVarStock;
      }
      variants[vIdx] = {
        ...v,
        stock_quantity: newVarStock,
        purchase_price: newVarPrice,
      };
    }

    if (isPacking) {
      const pIdx = products.findIndex((pr) => pr.id === item.product_id);
      if (pIdx >= 0) {
        const pr = products[pIdx];
        const baseQty = effectiveQty * packSize;
        const oldStock = Number(pr.current_stock ?? 0);
        const oldPrice = Number(pr.purchase_price_single ?? effectiveUnit / packSize);
        const newStock = Math.max(0, oldStock - baseQty);
        const pricePerBase = effectiveUnit / packSize;
        let newPrice = oldPrice;
        if (oldStock > baseQty && newStock > 0) {
          const totalVal = oldStock * oldPrice - baseQty * pricePerBase;
          newPrice = totalVal / newStock;
        }
        products[pIdx] = {
          ...pr,
          current_stock: newStock,
          purchase_price_single: newPrice,
        };
      }
      return;
    }
  }

  const pIdx = products.findIndex((p) => p.id === item.product_id);
  if (pIdx >= 0) {
    const p = products[pIdx];
    const oldStock = Number(p.current_stock ?? 0);
    const oldPrice = Number(p.purchase_price_single ?? effectiveUnit);
    const newStock = Math.max(0, oldStock - effectiveQty);
    let newPrice = oldPrice;
    if (oldStock > effectiveQty && newStock > 0) {
      const totalVal = oldStock * oldPrice - effectiveQty * effectiveUnit;
      newPrice = weightedAverageUnitCost(newStock, oldPrice, 0, effectiveUnit);
      newPrice = totalVal / newStock;
    }
    products[pIdx] = {
      ...p,
      current_stock: newStock,
      purchase_price_single: newPrice,
    };
  }
}

export function updatePurchaseOrderLocal(
  payload: ReceivePurchasePayload
): { purchase_order_id: string; status: string } {
  const poId = payload.purchase_order_id;
  if (!poId) throw new Error("MISSING_PURCHASE_ORDER_ID");
  const shopIdVal = payload.shop_id;
  if (!shopIdVal) throw new Error("shop_id required");

  const orders = tableRows("purchase_orders");
  const poIdx = orders.findIndex((r) => r.id === poId);
  if (poIdx < 0) throw new Error(`PURCHASE_ORDER_NOT_FOUND:${poId}`);
  if (orders[poIdx].is_voided) throw new Error(`CANNOT_EDIT_VOIDED_PURCHASE_ORDER:${poId}`);

  const oldPo = orders[poIdx];
  const oldPaid = Number(oldPo.paid_amount ?? 0);
  const oldSupplier = oldPo.supplier_id as string | null;
  const oldTotal = Number(oldPo.total_amount ?? 0);
  const oldCredit = Math.max(0, oldTotal - oldPaid);

  const products = tableRows("products");
  const variants = tableRows("product_variants");
  const poItemsAll = tableRows("purchase_order_items");
  const oldItems = poItemsAll.filter((row) => row.purchase_order_id === poId);

  for (const row of oldItems) {
    revertPurchaseLineStockWac(
      {
        product_id: String(row.product_id),
        variant_id: (row.variant_id as string | null) ?? null,
        quantity: Number(row.quantity ?? 0),
        bonus_quantity: Number(row.bonus_quantity ?? 0),
        purchase_price: Number(row.purchase_price ?? row.unit_price ?? 0),
        discount_amount: Number(row.discount_amount ?? 0),
      },
      products,
      variants
    );
  }

  if (oldCredit > 0 && oldSupplier) {
    const parties = tableRows("parties");
    const nextParties = parties.map((party) => {
      if (party.id !== oldSupplier) return party;
      const inc = party.type === "dual" ? oldCredit : -oldCredit;
      return { ...party, current_balance: Number(party.current_balance ?? 0) + inc };
    });
    writeTable("parties", nextParties);
  }

  if (oldPaid > 0 && oldPo.account_id) {
    const accounts = tableRows("cash_accounts");
    const nextAccounts = accounts.map((acc) => {
      if (acc.id !== oldPo.account_id || acc.shop_id !== shopIdVal) return acc;
      return { ...acc, current_balance: Number(acc.current_balance ?? 0) + oldPaid };
    });
    writeTable("cash_accounts", nextAccounts);
  }

  const remainingPoItems = poItemsAll.filter((row) => row.purchase_order_id !== poId);
  writeTable("purchase_order_items", remainingPoItems);

  const credits = tableRows("credit_transactions");
  writeTable(
    "credit_transactions",
    credits.filter(
      (tx) =>
        !(tx.ref_type === "purchase" && tx.ref_id === poId) &&
        !(String(tx.remarks ?? "").includes(poId.slice(0, 8).toUpperCase()))
    )
  );

  const accTx = tableRows("account_transactions");
  writeTable(
    "account_transactions",
    accTx.filter((tx) => !(tx.ref_type === "purchase" && tx.ref_id === poId))
  );

  const total = Number(payload.total_amount ?? 0);
  const paid = Number(payload.paid_amount ?? 0);
  const creditAmount = Math.max(0, total - paid);

  orders[poIdx] = {
    ...oldPo,
    shop_id: shopIdVal,
    supplier_id: payload.supplier_id ?? null,
    total_amount: total,
    paid_amount: paid,
    discount: Number(payload.discount ?? 0),
    tax_amount: Number(payload.tax_amount ?? 0),
    status: payload.status ?? oldPo.status ?? "PAID",
    payment_mode: payload.payment_mode ?? "cash",
    notes: payload.notes ?? null,
    invoice_number: payload.invoice_number ?? null,
    account_id: paid > 0 ? payload.account_id ?? null : null,
  };
  writeTable("purchase_orders", orders);

  if (creditAmount > 0 && payload.supplier_id) {
    const parties = tableRows("parties");
    const nextParties = parties.map((party) => {
      if (party.id !== payload.supplier_id) return party;
      const inc = party.type === "dual" ? -creditAmount : creditAmount;
      return { ...party, current_balance: Number(party.current_balance ?? 0) + inc };
    });
    writeTable("parties", nextParties);

    const creditsNext = tableRows("credit_transactions");
    creditsNext.push({
      id: mockUuid("cr"),
      shop_id: shopIdVal,
      customer_id: payload.supplier_id,
      amount: creditAmount,
      transaction_type: "charge",
      remarks: `Purchase Order #${poId.slice(0, 8).toUpperCase()}`,
      created_at: new Date().toISOString(),
    });
    writeTable("credit_transactions", creditsNext);
  }

  if (paid > 0 && payload.account_id) {
    const accounts = tableRows("cash_accounts");
    const nextAccounts = accounts.map((acc) => {
      if (acc.id !== payload.account_id || acc.shop_id !== shopIdVal) return acc;
      return { ...acc, current_balance: Number(acc.current_balance ?? 0) - paid };
    });
    writeTable("cash_accounts", nextAccounts);

    const accTxNext = tableRows("account_transactions");
    accTxNext.push({
      id: mockUuid("atx"),
      shop_id: shopIdVal,
      account_id: payload.account_id,
      type: "withdrawal",
      amount: paid,
      ref_type: "purchase",
      ref_id: poId,
      remarks: `Purchase #${poId.slice(0, 8).toUpperCase()}`,
      created_at: new Date().toISOString(),
    });
    writeTable("account_transactions", accTxNext);
  }

  const poItems = tableRows("purchase_order_items");
  for (const item of payload.items ?? []) {
    const qty = Number(item.quantity ?? 0);
    const purchasePrice = Number(item.purchase_price ?? 0);

    poItems.push({
      id: mockUuid("poi"),
      purchase_order_id: poId,
      product_id: item.product_id,
      variant_id: item.variant_id ?? null,
      quantity: qty,
      unit_price: purchasePrice,
      purchase_price: purchasePrice,
      subtotal: purchasePrice * qty,
      bonus_quantity: Number(item.bonus_quantity ?? 0),
      discount_amount: Number(item.discount_amount ?? 0),
      batch_number: item.batch_number ?? null,
      expiry_date: item.expiry_date ?? null,
    });

    applyPurchaseLineStockWac(item, products, variants);
  }

  writeTable("purchase_order_items", poItems);
  writeTable("products", products);
  writeTable("product_variants", variants);

  return {
    purchase_order_id: poId,
    status: String(payload.status ?? orders[poIdx].status ?? "ok"),
  };
}