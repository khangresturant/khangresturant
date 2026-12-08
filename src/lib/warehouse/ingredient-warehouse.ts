import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReceivePurchaseItem } from "@/lib/money/types";

/** When false, purchases always land in kitchen; godown UI is hidden. */
export const RESTAURANT_INGREDIENT_GODOWN_ENABLED = false;

/** Central storage where supplier purchases land (restaurant). */
export const INGREDIENT_GODOWN_NAME = "Ingredient Godown";
export const INGREDIENT_GODOWN_LOCATION = "Main ingredient warehouse / godown";

/** Daily prep floor — import/issue ingredients here from godown. */
export const KITCHEN_STORE_NAME = "Kitchen Store";
export const KITCHEN_STORE_LOCATION = "Prep / back kitchen storage";

export type WarehouseRow = {
  id: string;
  name: string;
  location: string | null;
  created_at: string | null;
};

export const RESTAURANT_WAREHOUSE_PRESETS = [
  { name: INGREDIENT_GODOWN_NAME, location: INGREDIENT_GODOWN_LOCATION },
  { name: KITCHEN_STORE_NAME, location: KITCHEN_STORE_LOCATION },
] as const;

export const RESTAURANT_KITCHEN_STOCK_DEDUCT_MSG_EN =
  "On sale, ingredients deduct from Kitchen Store only — godown is not auto-used. Import godown → kitchen (Warehouse desk) before service if kitchen is low.";

export const RESTAURANT_KITCHEN_STOCK_DEDUCT_MSG_UR =
  "سیل پر کٹ صرف Kitchen Store سے ہوگی — godown خود minus نہیں۔ کم ہو تو پہلے godown سے kitchen میں transfer کریں۔";

export const INGREDIENT_WAREHOUSE_STEPS = [
  {
    step: 1,
    title: "Purchase ingredients",
    detail: "Use Restaurant Purchases — only raw ingredients (is_ingredient) appear in search.",
    href: "/dashboard/purchase",
  },
  {
    step: 2,
    title: "Receive location",
    detail: "Choose godown (default) or direct to kitchen on purchase — e.g. outside delivery straight to prep.",
    href: "/dashboard/purchase",
  },
  {
    step: 3,
    title: "Import to kitchen",
    detail: "Transfer godown → Kitchen Store for prep. Kitchen inventory is only what you issue here.",
    href: "/dashboard/restaurant/warehouse",
  },
  {
    step: 4,
    title: "Return to godown",
    detail: "Transfer kitchen → godown when closing prep or moving unused stock back to storage.",
    href: "/dashboard/restaurant/warehouse",
  },
] as const;

export type WarehouseTransferDirection = "godown_to_kitchen" | "kitchen_to_godown";

export type IngredientAdjustmentBin = "godown" | "kitchen";

export const ING_WH_ADJ_TAG = "[ING_WH_ADJ]";

export function formatIngredientAdjustmentNotes(opts: {
  bin: IngredientAdjustmentBin;
  delta: number;
  warehouseLabel: string;
  userNote?: string;
}): string {
  const sign = opts.delta >= 0 ? "+" : "";
  const user = (opts.userNote || "").trim();
  const core = `${ING_WH_ADJ_TAG} bin=${opts.bin} delta=${sign}${opts.delta.toFixed(4).replace(/\.?0+$/, "")}`;
  const line = `Adjustment (${opts.warehouseLabel}): ${sign}${opts.delta} — ${
    user || "Manual count / correction"
  }`;
  return `${line} ${core}`;
}

export function parseIngredientAdjustmentNotes(notes: string | null): {
  bin: IngredientAdjustmentBin | null;
  delta: number | null;
} {
  const n = notes || "";
  const binM = n.match(/bin=(godown|kitchen)/i);
  const deltaM = n.match(/delta=([+-]?\d+(?:\.\d+)?)/i);
  const bin = binM
    ? (binM[1].toLowerCase() as IngredientAdjustmentBin)
    : null;
  const delta = deltaM ? Number(deltaM[1]) : null;
  return { bin, delta };
}

export async function ensureRestaurantWarehouses(
  supabase: SupabaseClient,
  shopId: string
): Promise<WarehouseRow[]> {
  const { data: existing, error } = await supabase
    .from("warehouses")
    .select("id, name, location, created_at")
    .eq("shop_id", shopId)
    .order("created_at", { ascending: true });

  if (error) throw error;

  const byName = new Map(
    (existing ?? []).map((w) => [w.name.toLowerCase(), w as WarehouseRow])
  );
  const toInsert = RESTAURANT_WAREHOUSE_PRESETS.filter(
    (p) => !byName.has(p.name.toLowerCase())
  ).map((p) => ({
    shop_id: shopId,
    name: p.name,
    location: p.location,
  }));

  let created: WarehouseRow[] = [];
  if (toInsert.length > 0) {
    const { data, error: insertError } = await supabase
      .from("warehouses")
      .insert(toInsert)
      .select("id, name, location, created_at");
    if (insertError) throw insertError;
    created = (data ?? []) as WarehouseRow[];
  }

  const merged = [...(existing ?? []), ...created] as WarehouseRow[];
  return merged.sort(
    (a, b) =>
      new Date(a.created_at ?? 0).getTime() -
      new Date(b.created_at ?? 0).getTime()
  );
}

export function findIngredientGodown(warehouses: WarehouseRow[]): WarehouseRow | undefined {
  return warehouses.find((w) => w.name === INGREDIENT_GODOWN_NAME);
}

export function findKitchenStore(warehouses: WarehouseRow[]): WarehouseRow | undefined {
  return warehouses.find((w) => w.name === KITCHEN_STORE_NAME);
}

/** Book (base) qty received on one PO line — packing converts cartons → kg/pcs. */
export function purchaseItemBookQuantity(
  item: Pick<
    ReceivePurchaseItem,
    "quantity" | "bonus_quantity" | "is_packing" | "pack_size"
  >
): number {
  const received =
    Number(item.quantity ?? 0) + Number(item.bonus_quantity ?? 0);
  if (received <= 0) return 0;
  const packSize = Number(item.pack_size ?? 0);
  if (item.is_packing && packSize > 0) return received * packSize;
  return received;
}

export function parseWarehouseReceiveNameFromNotes(
  notes: string | null | undefined
): string | null {
  if (!notes) return null;
  const m = notes.match(/Warehouse receive:\s*([^|]+)/i);
  return m ? m[1].trim() : null;
}

export function resolvePurchaseDestinationWarehouseId(
  warehouses: WarehouseRow[],
  receiveName: string | null | undefined
): string | null {
  const kitchen = findKitchenStore(warehouses);
  if (!RESTAURANT_INGREDIENT_GODOWN_ENABLED) {
    return kitchen?.id ?? null;
  }
  const godown = findIngredientGodown(warehouses);
  if (!receiveName) return godown?.id ?? null;
  const exact = warehouses.find((w) => w.name === receiveName);
  if (exact) return exact.id;
  if (receiveName === KITCHEN_STORE_NAME) {
    return kitchen?.id ?? godown?.id ?? null;
  }
  if (receiveName === INGREDIENT_GODOWN_NAME) {
    return godown?.id ?? null;
  }
  return godown?.id ?? null;
}

/** Purchase UI / history: never surface godown when disabled. */
export function formatPurchaseWarehouseReceiveLabel(
  receiveName: string | null | undefined
): string {
  if (!RESTAURANT_INGREDIENT_GODOWN_ENABLED) return KITCHEN_STORE_NAME;
  if (receiveName === KITCHEN_STORE_NAME) return KITCHEN_STORE_NAME;
  if (receiveName === INGREDIENT_GODOWN_NAME) return INGREDIENT_GODOWN_NAME;
  return receiveName?.trim() || INGREDIENT_GODOWN_NAME;
}

export function sanitizePurchaseNotesForDisplay(
  notes: string | null | undefined
): string | null {
  if (!notes?.trim()) return null;
  if (RESTAURANT_INGREDIENT_GODOWN_ENABLED) return notes.trim();
  let n = notes.trim();
  n = n.replace(
    /Warehouse receive:\s*Ingredient Godown/gi,
    `Warehouse receive: ${KITCHEN_STORE_NAME}`
  );
  n = n.replace(/\bgodown\b/gi, "kitchen");
  return n.trim() || null;
}

type PoItemRow = {
  product_id: string;
  variant_id?: string | null;
  quantity: number;
  bonus_quantity?: number | null;
};

/** Attach is_packing / pack_size for warehouse bin math from PO item rows. */
export async function enrichPurchaseOrderItemsForWarehouse(
  supabase: SupabaseClient,
  items: PoItemRow[]
): Promise<ReceivePurchaseItem[]> {
  const out: ReceivePurchaseItem[] = [];
  for (const it of items) {
    let is_packing = false;
    let pack_size: number | null = null;
    if (it.variant_id) {
      const { data: v } = await supabase
        .from("product_variants")
        .select("is_packing, pack_size")
        .eq("id", it.variant_id)
        .maybeSingle();
      is_packing = !!v?.is_packing;
      pack_size = v?.pack_size != null ? Number(v.pack_size) : null;
    }
    out.push({
      product_id: it.product_id,
      variant_id: it.variant_id ?? null,
      quantity: Number(it.quantity) || 0,
      bonus_quantity: Number(it.bonus_quantity) || 0,
      purchase_price: 0,
      is_packing,
      pack_size,
    });
  }
  return out;
}

/**
 * Adjust warehouse bins by signed book qty (multiplier 1 = credit, -1 = reverse).
 */
export async function applyWarehouseStockDeltaForPurchase(
  supabase: SupabaseClient,
  shopId: string,
  warehouseId: string,
  items: ReceivePurchaseItem[],
  multiplier: 1 | -1
): Promise<void> {
  if (!warehouseId) return;

  for (const item of items) {
    const delta = purchaseItemBookQuantity(item) * multiplier;
    if (delta === 0) continue;

    const { data: existing, error: fetchErr } = await supabase
      .from("stock")
      .select("id, quantity_single")
      .eq("shop_id", shopId)
      .eq("product_id", item.product_id)
      .eq("warehouse_id", warehouseId)
      .maybeSingle();

    if (fetchErr) throw fetchErr;

    const nextQty = Math.max(
      0,
      Number(existing?.quantity_single ?? 0) + delta
    );

    if (existing?.id) {
      const { error } = await supabase
        .from("stock")
        .update({ quantity_single: nextQty })
        .eq("id", existing.id);
      if (error) throw error;
    } else if (nextQty > 0) {
      const { error } = await supabase.from("stock").insert({
        shop_id: shopId,
        product_id: item.product_id,
        warehouse_id: warehouseId,
        quantity_single: nextQty,
        quantity_pack: 0,
      });
      if (error) throw error;
    }
  }

  const warehouses = await ensureRestaurantWarehouses(supabase, shopId);
  const godown = findIngredientGodown(warehouses);
  const kitchen = findKitchenStore(warehouses);
  if (!godown?.id || !kitchen?.id) return;

  const seen = new Set<string>();
  for (const item of items) {
    const pid = item.product_id;
    if (!pid || seen.has(pid)) continue;
    seen.add(pid);
    try {
      await reconcileIngredientBinsToBook(
        supabase,
        shopId,
        pid,
        godown.id,
        kitchen.id
      );
    } catch (e) {
      console.warn("[applyWarehouseStockDeltaForPurchase] reconcile", pid, e);
    }
  }
}

/** Add received book qty to a warehouse row (after receive_purchase updates product totals). */
export async function creditWarehouseStockForPurchase(
  supabase: SupabaseClient,
  shopId: string,
  warehouseId: string,
  items: ReceivePurchaseItem[]
): Promise<void> {
  await applyWarehouseStockDeltaForPurchase(
    supabase,
    shopId,
    warehouseId,
    items,
    1
  );
}

/** Reverse prior warehouse credit for a PO (void or manual repair). */
export async function reverseWarehouseStockForPurchaseOrder(
  supabase: SupabaseClient,
  shopId: string,
  purchaseOrderId: string
): Promise<void> {
  const { data: po, error: poErr } = await supabase
    .from("purchase_orders")
    .select("notes")
    .eq("id", purchaseOrderId)
    .eq("shop_id", shopId)
    .maybeSingle();
  if (poErr) throw poErr;
  if (!po) return;

  const { data: rows, error: itemErr } = await supabase
    .from("purchase_order_items")
    .select("product_id, variant_id, quantity, bonus_quantity")
    .eq("purchase_order_id", purchaseOrderId);
  if (itemErr) throw itemErr;
  if (!rows?.length) return;

  const items = await enrichPurchaseOrderItemsForWarehouse(supabase, rows);
  const warehouses = await ensureRestaurantWarehouses(supabase, shopId);
  const whId = resolvePurchaseDestinationWarehouseId(
    warehouses,
    parseWarehouseReceiveNameFromNotes(po.notes)
  );
  if (!whId) return;

  await applyWarehouseStockDeltaForPurchase(
    supabase,
    shopId,
    whId,
    items,
    -1
  );
}

export type StockRow = {
  id: string;
  product_id: string | null;
  warehouse_id: string | null;
  quantity_single: number | null;
};

/** Raw bin qty (no “virtual unallocated” folded into godown). */
export function warehouseBinQty(
  productId: string,
  warehouseId: string,
  stockRows: StockRow[]
): number {
  return Number(
    stockRows.find(
      (r) => r.product_id === productId && r.warehouse_id === warehouseId
    )?.quantity_single ?? 0
  );
}

export function allocatedWarehouseQty(
  productId: string,
  stockRows: StockRow[]
): number {
  return stockRows
    .filter((r) => r.product_id === productId)
    .reduce((sum, r) => sum + Number(r.quantity_single ?? 0), 0);
}

const STOCK_RECONCILE_EPS = 0.0005;

/**
 * After purchase receive: bins must match product book stock.
 * Trims over-credited bins; assigns shortfall to godown so unallocated is clear.
 */
export async function reconcileIngredientBinsToBook(
  supabase: SupabaseClient,
  shopId: string,
  productId: string,
  godownId: string,
  kitchenId: string
): Promise<{ adjusted: boolean }> {
  const { data: prod, error: prodErr } = await supabase
    .from("products")
    .select("current_stock")
    .eq("id", productId)
    .maybeSingle();
  if (prodErr) throw prodErr;

  const book = Number(prod?.current_stock ?? 0);

  const { data: rowsRaw, error: stockErr } = await supabase
    .from("stock")
    .select("id, product_id, warehouse_id, quantity_single")
    .eq("shop_id", shopId)
    .eq("product_id", productId);
  if (stockErr) throw stockErr;
  const stockRows = (rowsRaw ?? []) as StockRow[];

  let godownQty = warehouseBinQty(productId, godownId, stockRows);
  let kitchenQty = warehouseBinQty(productId, kitchenId, stockRows);
  let allocated = godownQty + kitchenQty;

  if (allocated > book + STOCK_RECONCILE_EPS) {
    let excess = allocated - book;
    const trimKitchen = Math.min(excess, kitchenQty);
    kitchenQty -= trimKitchen;
    excess -= trimKitchen;
    const trimGodown = Math.min(excess, godownQty);
    godownQty -= trimGodown;
    await upsertWarehouseStockRow(
      supabase,
      shopId,
      productId,
      godownId,
      godownQty,
      stockRows
    );
    await upsertWarehouseStockRow(
      supabase,
      shopId,
      productId,
      kitchenId,
      kitchenQty,
      stockRows
    );
    return { adjusted: true };
  }

  if (book > allocated + STOCK_RECONCILE_EPS) {
    const shortfall = book - allocated;
    godownQty += shortfall;
    await upsertWarehouseStockRow(
      supabase,
      shopId,
      productId,
      godownId,
      godownQty,
      stockRows
    );
    return { adjusted: true };
  }

  return { adjusted: false };
}

/** After restaurant sale — never inflate godown; only trim bins above book. */
export async function trimWarehouseBinsToBook(
  supabase: SupabaseClient,
  shopId: string,
  productId: string,
  godownId: string,
  kitchenId: string
): Promise<void> {
  const { data: prod, error: prodErr } = await supabase
    .from("products")
    .select("current_stock")
    .eq("id", productId)
    .maybeSingle();
  if (prodErr) throw prodErr;

  const book = Number(prod?.current_stock ?? 0);

  const { data: rowsRaw, error: stockErr } = await supabase
    .from("stock")
    .select("id, product_id, warehouse_id, quantity_single")
    .eq("shop_id", shopId)
    .eq("product_id", productId);
  if (stockErr) throw stockErr;
  const stockRows = (rowsRaw ?? []) as StockRow[];

  let godownQty = warehouseBinQty(productId, godownId, stockRows);
  let kitchenQty = warehouseBinQty(productId, kitchenId, stockRows);
  const allocated = godownQty + kitchenQty;

  if (allocated <= book + STOCK_RECONCILE_EPS) return;

  let excess = allocated - book;
  const trimKitchen = Math.min(excess, kitchenQty);
  kitchenQty -= trimKitchen;
  excess -= trimKitchen;
  const trimGodown = Math.min(excess, godownQty);
  godownQty -= trimGodown;

  if (trimKitchen > 0) {
    await upsertWarehouseStockRow(
      supabase,
      shopId,
      productId,
      kitchenId,
      kitchenQty,
      stockRows
    );
  }
  if (trimGodown > 0) {
    await upsertWarehouseStockRow(
      supabase,
      shopId,
      productId,
      godownId,
      godownQty,
      stockRows
    );
  }
}

export function quantityAtWarehouse(
  productId: string,
  warehouseId: string,
  productCurrentStock: number,
  stockRows: StockRow[],
  primaryWarehouseId: string
): number {
  const rowsForProduct = stockRows.filter((r) => r.product_id === productId);
  const allocated = rowsForProduct.reduce(
    (sum, r) => sum + (r.quantity_single ?? 0),
    0
  );
  const rowQty =
    rowsForProduct.find((r) => r.warehouse_id === warehouseId)
      ?.quantity_single ?? 0;

  if (rowsForProduct.length === 0) {
    return warehouseId === primaryWarehouseId ? productCurrentStock ?? 0 : 0;
  }

  if (warehouseId === primaryWarehouseId) {
    const unallocated = Math.max(0, (productCurrentStock ?? 0) - allocated);
    return rowQty + unallocated;
  }

  return rowQty;
}

/** How much can be moved out of a warehouse for this product. */
export function availableToTransferFromWarehouse(
  productId: string,
  fromWarehouseId: string,
  productCurrentStock: number,
  stockRows: StockRow[],
  primaryWarehouseId: string
): number {
  return quantityAtWarehouse(
    productId,
    fromWarehouseId,
    productCurrentStock,
    stockRows,
    primaryWarehouseId
  );
}

export function computeWarehouseTransferQty(
  productId: string,
  quantity: number,
  fromWarehouseId: string,
  toWarehouseId: string,
  productCurrentStock: number,
  stockRows: StockRow[],
  primaryWarehouseId: string
): { fromNewQty: number; toNewQty: number } {
  const rowsForProduct = stockRows.filter((r) => r.product_id === productId);
  const fromRow = rowsForProduct.find((r) => r.warehouse_id === fromWarehouseId);
  const toRow = rowsForProduct.find((r) => r.warehouse_id === toWarehouseId);
  const allocated = rowsForProduct.reduce(
    (sum, r) => sum + (r.quantity_single ?? 0),
    0
  );
  const unallocated = Math.max(0, (productCurrentStock ?? 0) - allocated);

  let fromNewQty: number;
  if (fromWarehouseId === primaryWarehouseId) {
    const rowQty = fromRow?.quantity_single ?? 0;
    const takeFromUnallocated = Math.min(quantity, unallocated);
    const takeFromRow = quantity - takeFromUnallocated;
    fromNewQty = rowQty - takeFromRow;
  } else {
    fromNewQty = (fromRow?.quantity_single ?? 0) - quantity;
  }

  const toNewQty = (toRow?.quantity_single ?? 0) + quantity;
  return { fromNewQty, toNewQty };
}

export async function upsertWarehouseStockRow(
  supabase: SupabaseClient,
  shopId: string,
  productId: string,
  warehouseId: string,
  newQty: number,
  existingRows: StockRow[]
): Promise<void> {
  const existing = existingRows.find(
    (r) => r.product_id === productId && r.warehouse_id === warehouseId
  );

  if (newQty <= 0) {
    if (existing?.id) {
      const { error } = await supabase.from("stock").delete().eq("id", existing.id);
      if (error) throw error;
    }
    return;
  }

  if (existing?.id) {
    const { error } = await supabase
      .from("stock")
      .update({ quantity_single: newQty })
      .eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("stock").insert({
      shop_id: shopId,
      product_id: productId,
      warehouse_id: warehouseId,
      quantity_single: newQty,
      quantity_pack: 0,
    });
    if (error) throw error;
  }
}

export async function executeIngredientWarehouseTransfer(
  supabase: SupabaseClient,
  params: {
    shopId: string;
    productId: string;
    quantity: number;
    direction: WarehouseTransferDirection;
    godownId: string;
    kitchenId: string;
    productCurrentStock: number;
    stockRows: StockRow[];
    fromLabel: string;
    toLabel: string;
    notes?: string;
  }
): Promise<void> {
  const {
    shopId,
    productId,
    quantity,
    direction,
    godownId,
    kitchenId,
    productCurrentStock,
    stockRows,
    fromLabel,
    toLabel,
    notes,
  } = params;

  const fromId = direction === "godown_to_kitchen" ? godownId : kitchenId;
  const toId = direction === "godown_to_kitchen" ? kitchenId : godownId;
  const primaryWarehouseId = godownId;

  const avail = availableToTransferFromWarehouse(
    productId,
    fromId,
    productCurrentStock,
    stockRows,
    primaryWarehouseId
  );
  if (quantity > avail) {
    throw new Error(`Only ${avail} available at source location.`);
  }

  const { fromNewQty, toNewQty } = computeWarehouseTransferQty(
    productId,
    quantity,
    fromId,
    toId,
    productCurrentStock,
    stockRows,
    primaryWarehouseId
  );

  await upsertWarehouseStockRow(supabase, shopId, productId, fromId, fromNewQty, stockRows);
  await upsertWarehouseStockRow(supabase, shopId, productId, toId, toNewQty, stockRows);

  const verb =
    direction === "godown_to_kitchen" ? "Imported (godown → kitchen)" : "Returned (kitchen → godown)";
  const logNotes = [
    `${verb}: ${quantity} unit(s) from "${fromLabel}" to "${toLabel}".`,
    notes?.trim() || null,
  ]
    .filter(Boolean)
    .join(" ");

  const { error: logError } = await supabase.from("stock_adjustments").insert({
    shop_id: shopId,
    product_id: productId,
    quantity: 0,
    reason: "transfer",
    notes: logNotes,
  });
  if (logError) throw logError;
}

/** Manual +/- on godown or kitchen bin; book stock moves by the same delta. Logged for stock flow. */
export async function executeIngredientBinAdjustment(
  supabase: SupabaseClient,
  params: {
    shopId: string;
    productId: string;
    bin: IngredientAdjustmentBin;
    signedDelta: number;
    godownId: string;
    kitchenId: string;
    productCurrentStock: number;
    stockRows: StockRow[];
    userNote?: string;
  }
): Promise<void> {
  const {
    shopId,
    productId,
    bin,
    signedDelta,
    godownId,
    kitchenId,
    productCurrentStock,
    stockRows,
    userNote,
  } = params;

  const delta = Number(signedDelta);
  if (!Number.isFinite(delta) || Math.abs(delta) < 1e-9) {
    throw new Error("Enter a non-zero adjustment quantity.");
  }

  const warehouseId = bin === "godown" ? godownId : kitchenId;
  const warehouseLabel =
    bin === "godown" ? INGREDIENT_GODOWN_NAME : KITCHEN_STORE_NAME;
  const primaryWarehouseId = godownId;

  const absQty = Math.abs(delta);
  if (delta < 0) {
    const avail = availableToTransferFromWarehouse(
      productId,
      warehouseId,
      productCurrentStock,
      stockRows,
      primaryWarehouseId
    );
    if (absQty > avail + 1e-9) {
      throw new Error(
        `Only ${avail.toFixed(3)} available in ${warehouseLabel} for this adjustment.`
      );
    }
  }

  const rowsForProduct = stockRows.filter((r) => r.product_id === productId);
  const whRow = rowsForProduct.find((r) => r.warehouse_id === warehouseId);
  const rowQty = whRow?.quantity_single ?? 0;
  const allocated = rowsForProduct.reduce(
    (sum, r) => sum + (r.quantity_single ?? 0),
    0
  );
  const unallocated = Math.max(0, productCurrentStock - allocated);

  let nextBinQty: number;
  if (delta > 0) {
    nextBinQty = rowQty + delta;
  } else if (warehouseId === primaryWarehouseId) {
    const takeUnalloc = Math.min(absQty, unallocated);
    const takeRow = absQty - takeUnalloc;
    nextBinQty = rowQty - takeRow;
  } else {
    nextBinQty = rowQty - absQty;
  }

  if (nextBinQty < -1e-9) {
    throw new Error("Adjustment would make warehouse quantity negative.");
  }

  await upsertWarehouseStockRow(
    supabase,
    shopId,
    productId,
    warehouseId,
    Math.max(0, nextBinQty),
    stockRows
  );

  const rpc = delta > 0 ? "increment_product_stock" : "decrement_product_stock";
  const { error: rpcErr } = await supabase.rpc(rpc, {
    p_id: productId,
    qty: absQty,
  });
  if (rpcErr) throw rpcErr;

  const logNotes = formatIngredientAdjustmentNotes({
    bin,
    delta,
    warehouseLabel,
    userNote,
  });

  const { error: logError } = await supabase.from("stock_adjustments").insert({
    shop_id: shopId,
    product_id: productId,
    quantity: delta,
    reason: "ingredient_adjustment",
    notes: logNotes,
  });
  if (logError) throw logError;
}

type StockRequirementLike = { ingredient_product_id: string; quantity: number };

export type RetailCheckoutBinLine = {
  product_id: string;
  quantity: number;
};

/**
 * Retail POS checkout already decrements product book stock (pos_checkout RPC).
 * For ingredients with godown/kitchen bins, mirror that sale onto bins so
 * unallocated does not drift and restaurant kitchen settle still sees real qty.
 */
export async function syncRetailCheckoutToIngredientBins(
  supabase: SupabaseClient,
  shopId: string,
  lines: RetailCheckoutBinLine[]
): Promise<void> {
  if (!lines.length) return;

  let warehouses: Awaited<ReturnType<typeof ensureRestaurantWarehouses>>;
  try {
    warehouses = await ensureRestaurantWarehouses(supabase, shopId);
  } catch {
    return;
  }
  const godown = findIngredientGodown(warehouses);
  const kitchen = findKitchenStore(warehouses);
  if (!godown?.id || !kitchen?.id) return;

  const { data: stockRowsRaw, error: stockErr } = await supabase
    .from("stock")
    .select("id, product_id, warehouse_id, quantity_single")
    .eq("shop_id", shopId);
  if (stockErr) throw stockErr;
  let stockRows = (stockRowsRaw ?? []) as StockRow[];

  const merged = new Map<string, number>();
  for (const line of lines) {
    const q = Number(line.quantity) || 0;
    if (q <= 0) continue;
    merged.set(line.product_id, (merged.get(line.product_id) ?? 0) + q);
  }

  for (const [productId, qty] of merged) {
    const hasBins = stockRows.some((r) => r.product_id === productId);
    if (!hasBins) continue;

    let remaining = qty;
    let godownQty = warehouseBinQty(productId, godown.id, stockRows);
    let kitchenQty = warehouseBinQty(productId, kitchen.id, stockRows);

    const takeGodown = Math.min(remaining, godownQty);
    godownQty -= takeGodown;
    remaining -= takeGodown;
    const takeKitchen = Math.min(remaining, kitchenQty);
    kitchenQty -= takeKitchen;
    remaining -= takeKitchen;

    if (takeGodown > 0) {
      await upsertWarehouseStockRow(
        supabase,
        shopId,
        productId,
        godown.id,
        godownQty,
        stockRows
      );
      stockRows = stockRows.map((r) =>
        r.product_id === productId && r.warehouse_id === godown.id
          ? { ...r, quantity_single: godownQty }
          : r
      );
    }
    if (takeKitchen > 0) {
      await upsertWarehouseStockRow(
        supabase,
        shopId,
        productId,
        kitchen.id,
        kitchenQty,
        stockRows
      );
    }
  }
}

/** Move godown (and godown unallocated) into kitchen when prep needs more there. */
async function ensureKitchenPullFromGodown(
  supabase: SupabaseClient,
  shopId: string,
  godownId: string,
  kitchenId: string,
  merged: Map<string, number>,
  stockRows: StockRow[]
): Promise<StockRow[]> {
  let rows = stockRows;
  for (const [productId, needQty] of merged) {
    const kitchenAvail = warehouseBinQty(productId, kitchenId, rows);
    if (needQty <= kitchenAvail + STOCK_RECONCILE_EPS) continue;

    const { data: prod } = await supabase
      .from("products")
      .select("current_stock")
      .eq("id", productId)
      .maybeSingle();
    const book = Number(prod?.current_stock ?? 0);

    const shortfall = needQty - kitchenAvail;
    const godownAvail = availableToTransferFromWarehouse(
      productId,
      godownId,
      book,
      rows,
      godownId
    );
    const transferQty = Math.min(shortfall, godownAvail);
    if (transferQty <= STOCK_RECONCILE_EPS) continue;

    const { fromNewQty, toNewQty } = computeWarehouseTransferQty(
      productId,
      transferQty,
      godownId,
      kitchenId,
      book,
      rows,
      godownId
    );
    await upsertWarehouseStockRow(
      supabase,
      shopId,
      productId,
      godownId,
      fromNewQty,
      rows
    );
    await upsertWarehouseStockRow(
      supabase,
      shopId,
      productId,
      kitchenId,
      toNewQty,
      rows
    );
    rows = rows.map((r) => {
      if (r.product_id !== productId) return r;
      if (r.warehouse_id === godownId) return { ...r, quantity_single: fromNewQty };
      if (r.warehouse_id === kitchenId) return { ...r, quantity_single: toNewQty };
      return r;
    });
  }
  return rows;
}

/** Check kitchen bins only — no writes. */
export async function validateKitchenStockForRequirements(
  supabase: SupabaseClient,
  shopId: string,
  requirements: StockRequirementLike[],
  opts?: { allowNegative?: boolean }
): Promise<void> {
  if (!requirements.length || opts?.allowNegative) return;

  const warehouses = await ensureRestaurantWarehouses(supabase, shopId);
  const godown = findIngredientGodown(warehouses);
  const kitchen = findKitchenStore(warehouses);
  if (!godown?.id || !kitchen?.id) {
    throw new Error(
      "Kitchen Store / Godown warehouses missing. Open Restaurant → Warehouse once to create them."
    );
  }

  const merged = new Map<string, number>();
  for (const req of requirements) {
    const id = req.ingredient_product_id;
    const q = Number(req.quantity) || 0;
    if (q <= 0) continue;
    merged.set(id, (merged.get(id) ?? 0) + q);
  }
  if (!merged.size) return;

  const { data: stockRowsRaw, error: stockErr } = await supabase
    .from("stock")
    .select("id, product_id, warehouse_id, quantity_single")
    .eq("shop_id", shopId);
  if (stockErr) throw stockErr;
  let stockRows = (stockRowsRaw ?? []) as StockRow[];

  stockRows = await ensureKitchenPullFromGodown(
    supabase,
    shopId,
    godown.id,
    kitchen.id,
    merged,
    stockRows
  );

  for (const [productId, qty] of merged) {
    const { data: prod, error: prodErr } = await supabase
      .from("products")
      .select("id, name, current_stock")
      .eq("id", productId)
      .maybeSingle();
    if (prodErr) throw prodErr;

    const bookStock = Number(prod?.current_stock ?? 0);
    const kitchenAvail = quantityAtWarehouse(
      productId,
      kitchen.id,
      bookStock,
      stockRows,
      godown.id
    );

    if (qty > kitchenAvail + 1e-9) {
      const label = prod?.name ? String(prod.name) : "ingredient";
      throw new Error(
        `Kitchen stock low for ${label}: need ${qty.toFixed(3)}, kitchen has ${kitchenAvail.toFixed(3)}. ` +
          `Transfer godown → kitchen on Warehouse desk first.`
      );
    }
  }
}

/** Restaurant sales: consume / restore ingredients only on the Kitchen Store bin. */
export async function applyKitchenStockDeltaForRequirements(
  supabase: SupabaseClient,
  shopId: string,
  requirements: StockRequirementLike[],
  direction: "deduct" | "restore",
  opts?: { allowNegative?: boolean }
): Promise<void> {
  if (!requirements.length) return;

  const warehouses = await ensureRestaurantWarehouses(supabase, shopId);
  const godown = findIngredientGodown(warehouses);
  const kitchen = findKitchenStore(warehouses);
  if (!godown?.id || !kitchen?.id) {
    throw new Error(
      "Kitchen Store / Godown warehouses missing. Open Restaurant → Warehouse once to create them."
    );
  }

  const merged = new Map<string, number>();
  for (const req of requirements) {
    const id = req.ingredient_product_id;
    const q = Number(req.quantity) || 0;
    if (q <= 0) continue;
    merged.set(id, (merged.get(id) ?? 0) + q);
  }
  if (!merged.size) return;

  const { data: stockRowsRaw, error: stockErr } = await supabase
    .from("stock")
    .select("id, product_id, warehouse_id, quantity_single")
    .eq("shop_id", shopId);
  if (stockErr) throw stockErr;
  let stockRows = (stockRowsRaw ?? []) as StockRow[];

  if (direction === "deduct") {
    stockRows = await ensureKitchenPullFromGodown(
      supabase,
      shopId,
      godown.id,
      kitchen.id,
      merged,
      stockRows
    );
  }

  const sign = direction === "deduct" ? -1 : 1;

  for (const [productId, qty] of merged) {
    const { data: prod, error: prodErr } = await supabase
      .from("products")
      .select("id, name, current_stock")
      .eq("id", productId)
      .maybeSingle();
    if (prodErr) throw prodErr;

    const bookStock = Number(prod?.current_stock ?? 0);
    const kitchenAvail = quantityAtWarehouse(
      productId,
      kitchen.id,
      bookStock,
      stockRows,
      godown.id
    );

    if (
      direction === "deduct" &&
      !opts?.allowNegative &&
      qty > kitchenAvail + 1e-9
    ) {
      const label = prod?.name ? String(prod.name) : "ingredient";
      throw new Error(
        `Kitchen stock low for ${label}: need ${qty.toFixed(3)}, kitchen has ${kitchenAvail.toFixed(3)}. ` +
          `Transfer godown → kitchen on Warehouse desk first.`
      );
    }

    const kitchenRow = stockRows.find(
      (r) => r.product_id === productId && r.warehouse_id === kitchen.id
    );
    const currentKitchenQty = kitchenRow?.quantity_single ?? 0;
    const nextKitchenQty = currentKitchenQty + sign * qty;

    if (
      direction === "deduct" &&
      nextKitchenQty < -STOCK_RECONCILE_EPS &&
      !opts?.allowNegative
    ) {
      const label = prod?.name ? String(prod.name) : "ingredient";
      throw new Error(
        `Kitchen stock low for ${label}: need ${qty.toFixed(3)}, kitchen has ${kitchenAvail.toFixed(3)}. ` +
          `Transfer godown → kitchen on Warehouse desk first.`
      );
    }

    const kitchenBinQty =
      direction === "restore" ? Math.max(0, nextKitchenQty) : nextKitchenQty;

    await upsertWarehouseStockRow(
      supabase,
      shopId,
      productId,
      kitchen.id,
      kitchenBinQty,
      stockRows
    );

    stockRows = stockRows.map((r) => {
      if (r.product_id === productId && r.warehouse_id === kitchen.id) {
        return { ...r, quantity_single: kitchenBinQty };
      }
      return r;
    });

    const rpc =
      direction === "deduct" ? "decrement_product_stock" : "increment_product_stock";
    const { error: rpcErr } = await supabase.rpc(rpc, {
      p_id: productId,
      qty,
    });
    if (rpcErr) throw rpcErr;

    if (direction === "deduct") {
      await trimWarehouseBinsToBook(
        supabase,
        shopId,
        productId,
        godown.id,
        kitchen.id
      );
    }
  }
}