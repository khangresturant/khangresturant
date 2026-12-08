import type { SupabaseClient } from "@supabase/supabase-js";
import {
  findIngredientGodown,
  findKitchenStore,
  warehouseBinQty,
  type StockRow,
  type WarehouseRow,
} from "@/lib/warehouse/ingredient-warehouse";
import { fetchIngredientStockFlowEvents } from "@/lib/warehouse/stock-flow-report";

export type MonitorStatus = "ok" | "warn" | "error";

export type WarehouseMonitorCheck = {
  id: string;
  label: string;
  status: MonitorStatus;
  detail: string;
};

export type WarehouseDbSnapshot = {
  ingredientProducts: number;
  stockRows: number;
  warehouseCount: number;
  bookUnitsTotal: number;
  locatedUnitsTotal: number;
  mismatchSkus: number;
  purchaseOrders30d: number;
  transferLogs30d: number;
  wastageRows30d: number;
  settledInvoices30d: number;
  flowEvents30d: number;
  flowPurchase30d: number;
  flowTransfer30d: number;
  flowConsumption30d: number;
  flowWastage30d: number;
};

export type WarehouseMonitorReport = {
  checkedAt: string;
  snapshot: WarehouseDbSnapshot;
  checks: WarehouseMonitorCheck[];
};

type IngredientRow = {
  id: string;
  name: string;
  current_stock: number | null;
  is_ingredient?: boolean | null;
};

function rangeLast30Days(): { startIso: string; endIso: string } {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - 30);
  return {
    startIso: `${start.toISOString().split("T")[0]}T00:00:00.000Z`,
    endIso: end.toISOString(),
  };
}

/** Pull live tables and cross-check dashboard + flow report vs database. */
export async function runWarehouseDataMonitor(
  supabase: SupabaseClient,
  shopId: string,
  warehouses: WarehouseRow[],
  ingredients: IngredientRow[],
  stockRows: StockRow[]
): Promise<WarehouseMonitorReport> {
  const checkedAt = new Date().toISOString();
  const godown = findIngredientGodown(warehouses);
  const kitchen = findKitchenStore(warehouses);
  const godownId = godown?.id ?? "";
  const kitchenId = kitchen?.id ?? "";
  const { startIso, endIso } = rangeLast30Days();

  let bookUnitsTotal = 0;
  let locatedUnitsTotal = 0;
  let mismatchSkus = 0;

  for (const p of ingredients) {
    const book = Number(p.current_stock ?? 0);
    bookUnitsTotal += book;
    if (!godownId || !kitchenId) continue;
    const located =
      warehouseBinQty(p.id, godownId, stockRows) +
      warehouseBinQty(p.id, kitchenId, stockRows);
    locatedUnitsTotal += located;
    if (Math.abs(book - located) > 0.001) mismatchSkus += 1;
  }

  const [poRes, trRes, wasteRes, invRes] = await Promise.all([
    supabase
      .from("purchase_orders")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shopId)
      .eq("is_voided", false)
      .gte("created_at", startIso)
      .lte("created_at", endIso),
    supabase
      .from("stock_adjustments")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shopId)
      .eq("reason", "transfer")
      .gte("created_at", startIso)
      .lte("created_at", endIso),
    supabase
      .from("product_wastage")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shopId)
      .gte("created_at", startIso)
      .lte("created_at", endIso),
    supabase
      .from("invoices")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shopId)
      .eq("is_voided", false)
      .gte("created_at", startIso)
      .lte("created_at", endIso),
  ]);

  let flow: Awaited<ReturnType<typeof fetchIngredientStockFlowEvents>> = [];
  try {
    flow = await fetchIngredientStockFlowEvents(
      supabase,
      shopId,
      startIso,
      endIso
    );
  } catch {
    flow = [];
  }

  const flowPurchase30d = flow.filter((e) => e.type === "purchase_in").length;
  const flowTransfer30d = flow.filter(
    (e) => e.type === "import_to_kitchen" || e.type === "return_to_godown"
  ).length;
  const flowConsumption30d = flow.filter(
    (e) => e.type === "kitchen_consumption"
  ).length;
  const flowWastage30d = flow.filter((e) => e.type === "wastage").length;

  const snapshot: WarehouseDbSnapshot = {
    ingredientProducts: ingredients.length,
    stockRows: stockRows.length,
    warehouseCount: warehouses.length,
    bookUnitsTotal,
    locatedUnitsTotal,
    mismatchSkus,
    purchaseOrders30d: poRes.count ?? 0,
    transferLogs30d: trRes.count ?? 0,
    wastageRows30d: wasteRes.count ?? 0,
    settledInvoices30d: invRes.count ?? 0,
    flowEvents30d: flow.length,
    flowPurchase30d,
    flowTransfer30d,
    flowConsumption30d,
    flowWastage30d,
  };

  const checks: WarehouseMonitorCheck[] = [];

  if (!godown || !kitchen) {
    checks.push({
      id: "warehouses",
      label: "Godown + kitchen warehouses",
      status: "error",
      detail: "Required warehouse rows missing in `warehouses` table — auto-create failed or RLS blocked.",
    });
  } else {
    checks.push({
      id: "warehouses",
      label: "Godown + kitchen warehouses",
      status: "ok",
      detail: `${godown.name} & ${kitchen.name} loaded from database.`,
    });
  }

  checks.push({
    id: "ingredients",
    label: "Ingredient products (`products.is_ingredient`)",
    status: ingredients.length > 0 ? "ok" : "warn",
    detail:
      ingredients.length > 0
        ? `${ingredients.length} ingredient SKU(s) from live products query.`
        : "No ingredients — mark raw items as ingredient in Products.",
  });

  checks.push({
    id: "stock_rows",
    label: "Warehouse bin rows (`stock`)",
    status: "ok",
    detail: `${snapshot.stockRows} row(s) across all warehouses for this shop.`,
  });

  checks.push({
    id: "book_vs_bins",
    label: "Book stock vs godown+kitchen",
    status:
      mismatchSkus === 0
        ? "ok"
        : mismatchSkus <= 5
          ? "warn"
          : "warn",
    detail:
      mismatchSkus === 0
        ? `Book ${roundQty(bookUnitsTotal)} = located ${roundQty(locatedUnitsTotal)} units.`
        : `${mismatchSkus} SKU(s) where book ≠ bins (unallocated in godown row). Run transfers or receive with warehouse target.`,
  });

  const poDb = snapshot.purchaseOrders30d;
  if (poDb > 0 && flowPurchase30d === 0) {
    checks.push({
      id: "flow_purchase",
      label: "Flow report ↔ purchases (30d)",
      status: "warn",
      detail: `DB has ${poDb} PO(s) but flow shows 0 purchase lines — check dates or ingredient flags.`,
    });
  } else {
    checks.push({
      id: "flow_purchase",
      label: "Flow report ↔ purchases (30d)",
      status: "ok",
      detail: `DB POs: ${poDb} · flow purchase lines: ${flowPurchase30d} (line per ingredient item).`,
    });
  }

  if (snapshot.transferLogs30d > 0 && flowTransfer30d === 0) {
    checks.push({
      id: "flow_transfer",
      label: "Flow report ↔ transfers (30d)",
      status: "warn",
      detail: `${snapshot.transferLogs30d} transfer log(s) in DB but none parsed in flow — check adjustment notes.`,
    });
  } else {
    checks.push({
      id: "flow_transfer",
      label: "Flow report ↔ transfers (30d)",
      status: "ok",
      detail: `DB transfers: ${snapshot.transferLogs30d} · flow transfer events: ${flowTransfer30d}.`,
    });
  }

  if (snapshot.wastageRows30d > 0 && flowWastage30d === 0) {
    checks.push({
      id: "flow_waste",
      label: "Flow report ↔ wastage (30d)",
      status: "warn",
      detail: `${snapshot.wastageRows30d} wastage row(s) in DB but flow shows 0 — product may not be ingredient.`,
    });
  } else {
    checks.push({
      id: "flow_waste",
      label: "Flow report ↔ wastage (30d)",
      status: "ok",
      detail: `DB wastage: ${snapshot.wastageRows30d} · flow: ${flowWastage30d}.`,
    });
  }

  if (snapshot.settledInvoices30d > 0 && flowConsumption30d === 0) {
    checks.push({
      id: "flow_consumption",
      label: "Flow report ↔ sales / recipes (30d)",
      status: "warn",
      detail: `${snapshot.settledInvoices30d} invoice(s) but no recipe consumption lines — add recipes or check invoice status.`,
    });
  } else {
    checks.push({
      id: "flow_consumption",
      label: "Flow report ↔ sales / recipes (30d)",
      status: "ok",
      detail: `Invoices (30d): ${snapshot.settledInvoices30d} · consumption lines: ${flowConsumption30d}.`,
    });
  }

  const unknownWh = stockRows.filter(
    (r) =>
      r.warehouse_id &&
      r.warehouse_id !== godownId &&
      r.warehouse_id !== kitchenId
  ).length;
  if (unknownWh > 0) {
    checks.push({
      id: "orphan_bins",
      label: "Stock in other warehouses",
      status: "warn",
      detail: `${unknownWh} stock row(s) tied to warehouses other than godown/kitchen.`,
    });
  }

  return { checkedAt, snapshot, checks };
}

function roundQty(n: number): string {
  const r = Math.round(n * 1000) / 1000;
  return r % 1 === 0 ? String(r) : r.toFixed(2);
}