import type { SupabaseClient } from "@supabase/supabase-js";
import {
  pickRecipeRowsForSize,
  roundMoney,
  roundStockQty,
} from "@/lib/restaurant-recipe-cost";
import {
  INGREDIENT_GODOWN_NAME,
  KITCHEN_STORE_NAME,
  parseIngredientAdjustmentNotes,
} from "@/lib/warehouse/ingredient-warehouse";
import {
  ingredientStockSingleLine,
  type IngredientPackingVariant,
} from "@/lib/inventory/ingredient-stock-display";

export type StockFlowEventType =
  | "purchase_in"
  | "import_to_kitchen"
  | "return_to_godown"
  | "kitchen_consumption"
  | "wastage"
  | "adjustment";

export type StockFlowEvent = {
  id: string;
  at: string;
  productId: string;
  productName: string;
  productCode: string | null;
  unit: string | null;
  type: StockFlowEventType;
  qty: number;
  unitCost: number;
  value: number;
  ref: string;
  detail: string;
  locationFrom: string;
  locationTo: string;
  /** Signed qty for manual warehouse adjustments (+ in / − out). */
  signedQty?: number;
};

export type StockFlowItemSummary = {
  productId: string;
  productName: string;
  unit: string | null;
  purchaseIn: number;
  importKitchen: number;
  returnGodown: number;
  kitchenConsumed: number;
  wastage: number;
  adjustment: number;
  netIn: number;
};

function loc(type: StockFlowEventType): { from: string; to: string } {
  switch (type) {
    case "purchase_in":
      return { from: "Supplier", to: INGREDIENT_GODOWN_NAME };
    case "import_to_kitchen":
      return { from: INGREDIENT_GODOWN_NAME, to: KITCHEN_STORE_NAME };
    case "return_to_godown":
      return { from: KITCHEN_STORE_NAME, to: INGREDIENT_GODOWN_NAME };
    case "kitchen_consumption":
      return { from: KITCHEN_STORE_NAME, to: "Production / sold dishes" };
    case "wastage":
      return { from: KITCHEN_STORE_NAME, to: "Loss / waste" };
    default:
      return { from: "—", to: "Stock adjustment" };
  }
}

function withLocations(
  e: Omit<StockFlowEvent, "locationFrom" | "locationTo">
): StockFlowEvent {
  const l = loc(e.type);
  return { ...e, locationFrom: l.from, locationTo: l.to };
}

function parseTransferType(notes: string | null): StockFlowEventType {
  const n = (notes || "").toLowerCase();
  if (n.includes("returned (kitchen")) return "return_to_godown";
  if (n.includes("imported (godown")) return "import_to_kitchen";
  if (n.includes("to \"kitchen store\"") || n.includes("to kitchen")) {
    return "import_to_kitchen";
  }
  if (n.includes("to \"ingredient godown\"") || n.includes("return")) {
    return "return_to_godown";
  }
  return "import_to_kitchen";
}

function parseTransferQty(notes: string | null): number {
  const m = (notes || "").match(/(\d+(?:\.\d+)?)\s+unit/i);
  if (m) return Number(m[1]);
  const m2 = (notes || "").match(/(\d+(?:\.\d+)?)\s+\w+\(s\)/i);
  if (m2) return Number(m2[1]);
  return 0;
}

type PurchaseOrderRow = {
  id: string;
  created_at: string | null;
  updated_at?: string | null;
  invoice_number: string | null;
  notes?: string | null;
};

export async function fetchShopIngredientIds(
  supabase: SupabaseClient,
  shopId: string
): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("products")
    .select("id, is_ingredient")
    .eq("shop_id", shopId);

  if (error?.message?.includes("is_ingredient")) {
    return new Set();
  }
  if (error) throw error;

  return new Set(
    (data || [])
      .filter((p) => p.is_ingredient === true)
      .map((p) => p.id as string)
  );
}

function isIngredientProduct(
  productId: string,
  prod: { is_ingredient?: boolean | null } | null | undefined,
  ingredientIds: Set<string>
): boolean {
  if (ingredientIds.size > 0) return ingredientIds.has(productId);
  return prod?.is_ingredient === true;
}

function purchaseStockInAt(order: PurchaseOrderRow, startIso: string): string {
  const created = order.created_at ?? startIso;
  const updated = order.updated_at ?? null;
  if (!updated) return created;
  return new Date(updated).getTime() >= new Date(created).getTime()
    ? updated
    : created;
}

function withLocationsMaybeKitchenPurchase(
  e: Omit<StockFlowEvent, "locationFrom" | "locationTo">,
  receiveTarget?: "godown" | "kitchen"
): StockFlowEvent {
  if (e.type === "purchase_in" && receiveTarget === "kitchen") {
    return {
      ...e,
      locationFrom: "Supplier",
      locationTo: KITCHEN_STORE_NAME,
    };
  }
  return withLocations(e);
}

async function mergePurchaseOrdersInRange(
  supabase: SupabaseClient,
  shopId: string,
  startIso: string,
  endIso: string
): Promise<PurchaseOrderRow[]> {
  const selectCols =
    "id, created_at, updated_at, invoice_number, is_voided, notes";
  const base = () =>
    supabase
      .from("purchase_orders")
      .select(selectCols)
      .eq("shop_id", shopId)
      .eq("is_voided", false);

  const [byCreated, byUpdated] = await Promise.all([
    base().gte("created_at", startIso).lte("created_at", endIso),
    base().gte("updated_at", startIso).lte("updated_at", endIso),
  ]);

  if (byCreated.error) throw byCreated.error;
  if (byUpdated.error && !byUpdated.error.message?.includes("updated_at")) {
    throw byUpdated.error;
  }

  const map = new Map<string, PurchaseOrderRow>();
  for (const o of byCreated.data || []) {
    map.set(o.id, o as PurchaseOrderRow);
  }
  for (const o of byUpdated.data || []) {
    if (!map.has(o.id)) map.set(o.id, o as PurchaseOrderRow);
  }
  return [...map.values()];
}

export async function fetchIngredientStockFlowEvents(
  supabase: SupabaseClient,
  shopId: string,
  startIso: string,
  endIso: string
): Promise<StockFlowEvent[]> {
  const events: StockFlowEvent[] = [];
  const ingredientIds = await fetchShopIngredientIds(supabase, shopId);

  const orders = await mergePurchaseOrdersInRange(
    supabase,
    shopId,
    startIso,
    endIso
  );

  const orderIds = orders.map((o) => o.id);
  const orderMeta = new Map(
    orders.map((o) => [
      o.id,
      o.invoice_number || o.id.slice(0, 8).toUpperCase(),
    ])
  );
  const orderAt = new Map(
    orders.map((o) => [o.id, purchaseStockInAt(o, startIso)])
  );
  const purchaseReceiveTarget = (poId: string): "godown" | "kitchen" => {
    const notes = String(
      orders.find((o) => o.id === poId)?.notes ?? ""
    ).toLowerCase();
    if (
      notes.includes(KITCHEN_STORE_NAME.toLowerCase()) ||
      notes.includes("kitchen (direct)") ||
      notes.includes("direct kitchen") ||
      notes.includes("warehouse receive: kitchen")
    ) {
      return "kitchen";
    }
    return "godown";
  };

  if (orderIds.length > 0) {
    const { data: poItems, error: itemErr } = await supabase
      .from("purchase_order_items")
      .select(
        `
        id,
        product_id,
        quantity,
        bonus_quantity,
        purchase_price,
        purchase_order_id,
        products ( name, code, unit, is_ingredient, purchase_price_single )
      `
      )
      .in("purchase_order_id", orderIds);

    if (itemErr) throw itemErr;

    for (const row of poItems || []) {
      const prod = row.products as
        | {
            name: string;
            code: string | null;
            unit: string | null;
            is_ingredient?: boolean | null;
            purchase_price_single?: number | null;
          }
        | {
            name: string;
            code: string | null;
            unit: string | null;
            is_ingredient?: boolean | null;
            purchase_price_single?: number | null;
          }[]
        | null;
      const p = prod && Array.isArray(prod) ? prod[0] : prod;
      const productId = row.product_id as string;
      if (!p || !isIngredientProduct(productId, p, ingredientIds)) continue;

      const paidQty = Number(row.quantity ?? 0);
      const bonusQty = Number(row.bonus_quantity ?? 0);
      const qty = paidQty + bonusQty;
      if (qty <= 0) continue;

      const unitCost = Number(
        row.purchase_price ?? p.purchase_price_single ?? 0
      );
      const poId = row.purchase_order_id as string;
      const at = orderAt.get(poId) ?? startIso;
      const poRef = orderMeta.get(poId) || "PO";
      const receiveTarget = purchaseReceiveTarget(poId);
      const qtyBreakdown =
        bonusQty > 0 ? `${paidQty} + ${bonusQty} bonus` : String(paidQty);

      events.push(
        withLocationsMaybeKitchenPurchase(
          {
            id: `po-${row.id}`,
            at,
            productId,
            productName: p.name,
            productCode: p.code,
            unit: p.unit,
            type: "purchase_in",
            qty,
            unitCost,
            value: qty * unitCost,
            ref: poRef,
            detail: `Purchase receive · PO #${poRef} · ${qtyBreakdown}${
              receiveTarget === "kitchen" ? ` · → ${KITCHEN_STORE_NAME}` : ""
            }`,
          },
          receiveTarget
        )
      );
    }
  }

  const { data: transfers, error: trErr } = await supabase
    .from("stock_adjustments")
    .select(
      `
      id,
      created_at,
      notes,
      quantity,
      reason,
      product_id,
      products ( name, code, unit, is_ingredient, purchase_price_single )
    `
    )
    .eq("shop_id", shopId)
    .gte("created_at", startIso)
    .lte("created_at", endIso)
    .order("created_at", { ascending: false });

  if (trErr) throw trErr;

  for (const row of transfers || []) {
    const prodRel = row.products as
      | {
          name: string;
          code: string | null;
          unit: string | null;
          is_ingredient?: boolean | null;
          purchase_price_single?: number | null;
        }
      | {
          name: string;
          code: string | null;
          unit: string | null;
          is_ingredient?: boolean | null;
          purchase_price_single?: number | null;
        }[]
      | null;
    const prod =
      prodRel && Array.isArray(prodRel) ? prodRel[0] : prodRel;
    const productId = row.product_id as string;
    if (!prod || !isIngredientProduct(productId, prod, ingredientIds)) continue;

    const unitCost = Number(prod.purchase_price_single ?? 0);
    const reason = String(row.reason || "");

    if (reason === "ingredient_adjustment") {
      const signed = Number(row.quantity ?? 0);
      const parsed = parseIngredientAdjustmentNotes(row.notes);
      const delta = parsed.delta ?? signed;
      const qty = Math.abs(delta);
      if (qty <= 0) continue;
      const binLabel =
        parsed.bin === "kitchen" ? KITCHEN_STORE_NAME : INGREDIENT_GODOWN_NAME;
      const inflow = delta > 0;
      events.push({
        id: `adj-${row.id}`,
        at: row.created_at || startIso,
        productId: row.product_id as string,
        productName: prod.name,
        productCode: prod.code,
        unit: prod.unit,
        type: "adjustment",
        qty,
        signedQty: delta,
        unitCost,
        value: qty * unitCost,
        ref: inflow ? "ADJ+" : "ADJ−",
        detail: row.notes || "Warehouse stock adjustment",
        locationFrom: inflow ? "Manual adjustment (in)" : binLabel,
        locationTo: inflow ? binLabel : "Manual adjustment (out)",
      });
      continue;
    }

    if (reason === "transfer") {
      const type = parseTransferType(row.notes);
      const qty = parseTransferQty(row.notes) || Math.abs(Number(row.quantity ?? 0));
      events.push(
        withLocations({
          id: `tr-${row.id}`,
          at: row.created_at || startIso,
          productId: row.product_id as string,
          productName: prod.name,
          productCode: prod.code,
          unit: prod.unit,
          type,
          qty,
          unitCost,
          value: qty * unitCost,
          ref: "WH-TRF",
          detail: row.notes || "Warehouse transfer",
        })
      );
      continue;
    }

    const qty = Math.abs(Number(row.quantity ?? 0));
    if (qty <= 0) continue;
    events.push(
      withLocations({
        id: `adj-${row.id}`,
        at: row.created_at || startIso,
        productId: row.product_id as string,
        productName: prod.name,
        productCode: prod.code,
        unit: prod.unit,
        type: "adjustment",
        qty,
        unitCost,
        value: qty * unitCost,
        ref: reason || "ADJ",
        detail: row.notes || reason,
      })
    );
  }

  const { data: waste, error: wErr } = await supabase
    .from("product_wastage")
    .select(
      `
      id,
      created_at,
      quantity,
      reason,
      cost_at_wastage,
      product_id,
      product:products ( name, code, unit, is_ingredient, purchase_price_single )
    `
    )
    .eq("shop_id", shopId)
    .gte("created_at", startIso)
    .lte("created_at", endIso);

  if (wErr) throw wErr;

  for (const row of waste || []) {
    const prod = row.product as
      | {
          name: string;
          code: string | null;
          unit: string | null;
          is_ingredient?: boolean | null;
          purchase_price_single?: number | null;
        }
      | {
          name: string;
          code: string | null;
          unit: string | null;
          is_ingredient?: boolean | null;
          purchase_price_single?: number | null;
        }[]
      | null;
    const p = prod && Array.isArray(prod) ? prod[0] : prod;
    const productId = row.product_id as string;
    if (!p || !isIngredientProduct(productId, p, ingredientIds)) continue;

    const qty = Number(row.quantity ?? 0);
    if (qty <= 0) continue;
    const unitCost = Number(
      row.cost_at_wastage ?? p.purchase_price_single ?? 0
    );
    events.push(
      withLocations({
        id: `w-${row.id}`,
        at: row.created_at || startIso,
        productId,
        productName: p.name,
        productCode: p.code,
        unit: p.unit,
        type: "wastage",
        qty,
        unitCost,
        value: qty * unitCost,
        ref: "WASTE",
        detail: row.reason || "Wastage",
      })
    );
  }

  await appendKitchenConsumptionEvents(
    supabase,
    shopId,
    startIso,
    endIso,
    events
  );

  events.sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()
  );
  return events;
}

async function appendKitchenConsumptionEvents(
  supabase: SupabaseClient,
  shopId: string,
  startIso: string,
  endIso: string,
  events: StockFlowEvent[]
): Promise<void> {
  const { data: products, error: pErr } = await supabase
    .from("products")
    .select("id, name, code, unit, is_ingredient, purchase_price_single")
    .eq("shop_id", shopId);
  if (pErr) return;

  const ingredients = new Map(
    (products || [])
      .filter((p) => p.is_ingredient === true)
      .map((p) => [p.id, p])
  );
  if (ingredients.size === 0) return;

  let { data: recipes } = await supabase
    .from("product_recipes")
    .select(
      "parent_product_id, ingredient_product_id, quantity, menu_size_id"
    );

  if (!recipes?.length) return;

  const recipesByParent = new Map<string, typeof recipes>();
  for (const r of recipes) {
    const list = recipesByParent.get(r.parent_product_id) ?? [];
    list.push(r);
    recipesByParent.set(r.parent_product_id, list);
  }

  const menuNameById = new Map(
    (products || []).map((p) => [p.id, p.name])
  );

  const SETTLED = ["paid", "partial", "unpaid"];
  let invRes = await supabase
    .from("invoices")
    .select(
      `
      id,
      created_at,
      status,
      order_number,
      invoice_items (
        product_id,
        quantity,
        packing_name,
        menu_size_id
      )
    `
    )
    .eq("shop_id", shopId)
    .eq("is_voided", false)
    .neq("status", "draft")
    .neq("status", "quotation")
    .neq("status", "cancelled")
    .gte("created_at", startIso)
    .lte("created_at", endIso);

  if (invRes.error?.message?.includes("service_type")) {
    invRes = await supabase
      .from("invoices")
      .select(
        `
      id,
      created_at,
      status,
      order_number,
      invoice_items (
        product_id,
        quantity,
        packing_name,
        menu_size_id
      )
    `
      )
      .eq("shop_id", shopId)
      .eq("is_voided", false)
      .gte("created_at", startIso)
      .lte("created_at", endIso);
  }
  if (invRes.error) return;

  type Agg = {
    at: string;
    productId: string;
    qty: number;
    dishes: string[];
    orderRef: string;
  };
  const agg = new Map<string, Agg>();

  for (const inv of invRes.data || []) {
    const status = String(inv.status || "").toLowerCase();
    if (!SETTLED.includes(status)) continue;
    const orderRef =
      inv.order_number || String(inv.id).slice(0, 8).toUpperCase();

    for (const item of inv.invoice_items || []) {
      const parentId = item.product_id as string;
      const saleQty = Number(item.quantity ?? 0);
      if (!parentId || saleQty <= 0) continue;

      const all = recipesByParent.get(parentId) || [];
      const picked = pickRecipeRowsForSize(
        all.map((r) => ({
          ingredient_product_id: r.ingredient_product_id,
          quantity: Number(r.quantity ?? 0),
          menu_size_id: r.menu_size_id,
        })),
        item.menu_size_id,
        item.packing_name
      );

      const dishLabel = `${menuNameById.get(parentId) || "Dish"} ×${saleQty}`;

      for (const rec of picked) {
        const ingId = rec.ingredient_product_id;
        const ing = ingredients.get(ingId);
        if (!ing) continue;
        const consumed = roundStockQty(rec.quantity * saleQty);
        if (consumed <= 0) continue;

        const key = `${inv.id}::${ingId}`;
        const cur = agg.get(key);
        if (cur) {
          cur.qty += consumed;
          if (!cur.dishes.includes(dishLabel)) cur.dishes.push(dishLabel);
        } else {
          agg.set(key, {
            at: inv.created_at || startIso,
            productId: ingId,
            qty: consumed,
            dishes: [dishLabel],
            orderRef,
          });
        }
      }
    }
  }

  for (const [key, row] of agg) {
    const ing = ingredients.get(row.productId);
    if (!ing) continue;
    const unitCost = Number(ing.purchase_price_single ?? 0);
    events.push(
      withLocations({
        id: `cons-${key}`,
        at: row.at,
        productId: row.productId,
        productName: ing.name,
        productCode: ing.code ?? null,
        unit: ing.unit,
        type: "kitchen_consumption",
        qty: row.qty,
        unitCost,
        value: roundMoney(row.qty * unitCost),
        ref: `ORD-${row.orderRef}`,
        detail: `Recipe use (sale): ${row.dishes.join("; ")} · Order #${row.orderRef}`,
      })
    );
  }
}

export function summarizeStockFlowByItem(
  events: StockFlowEvent[]
): StockFlowItemSummary[] {
  const map = new Map<string, StockFlowItemSummary>();

  for (const e of events) {
    let row = map.get(e.productId);
    if (!row) {
      row = {
        productId: e.productId,
        productName: e.productName,
        unit: e.unit,
        purchaseIn: 0,
        importKitchen: 0,
        returnGodown: 0,
        kitchenConsumed: 0,
        wastage: 0,
        adjustment: 0,
        netIn: 0,
      };
      map.set(e.productId, row);
    }
    switch (e.type) {
      case "purchase_in":
        row.purchaseIn += e.qty;
        break;
      case "import_to_kitchen":
        row.importKitchen += e.qty;
        break;
      case "return_to_godown":
        row.returnGodown += e.qty;
        break;
      case "kitchen_consumption":
        row.kitchenConsumed += e.qty;
        break;
      case "wastage":
        row.wastage += e.qty;
        break;
      case "adjustment":
        row.adjustment += e.signedQty ?? -e.qty;
        break;
    }
    row.netIn =
      row.purchaseIn +
      row.returnGodown -
      row.importKitchen -
      row.kitchenConsumed -
      row.wastage -
      row.adjustment;
  }

  return [...map.values()].sort((a, b) =>
    a.productName.localeCompare(b.productName)
  );
}

export type PeriodBucket = {
  key: string;
  label: string;
  purchaseIn: number;
  importKitchen: number;
  returnGodown: number;
  wastage: number;
  kitchenConsumed: number;
  events: number;
};

function emptyBucket(key: string, label: string): PeriodBucket {
  return {
    key,
    label,
    purchaseIn: 0,
    importKitchen: 0,
    returnGodown: 0,
    wastage: 0,
    kitchenConsumed: 0,
    events: 0,
  };
}

export function bucketStockFlowByDay(events: StockFlowEvent[]): PeriodBucket[] {
  const map = new Map<string, PeriodBucket>();
  for (const e of events) {
    const key = e.at.slice(0, 10);
    let b = map.get(key);
    if (!b) {
      b = emptyBucket(key, key);
      map.set(key, b);
    }
    b.events += 1;
    if (e.type === "purchase_in") b.purchaseIn += e.qty;
    if (e.type === "import_to_kitchen") b.importKitchen += e.qty;
    if (e.type === "return_to_godown") b.returnGodown += e.qty;
    if (e.type === "kitchen_consumption") b.kitchenConsumed += e.qty;
    if (e.type === "wastage") b.wastage += e.qty;
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
}

export function bucketStockFlowByMonth(events: StockFlowEvent[]): PeriodBucket[] {
  const map = new Map<string, PeriodBucket>();
  for (const e of events) {
    const key = e.at.slice(0, 7);
    let b = map.get(key);
    if (!b) {
      b = emptyBucket(key, key);
      map.set(key, b);
    }
    b.events += 1;
    if (e.type === "purchase_in") b.purchaseIn += e.qty;
    if (e.type === "import_to_kitchen") b.importKitchen += e.qty;
    if (e.type === "return_to_godown") b.returnGodown += e.qty;
    if (e.type === "kitchen_consumption") b.kitchenConsumed += e.qty;
    if (e.type === "wastage") b.wastage += e.qty;
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
}

export const STOCK_FLOW_TYPE_LABEL: Record<StockFlowEventType, string> = {
  purchase_in: "Purchase (receive stock)",
  import_to_kitchen: "Issue: Godown → Kitchen",
  return_to_godown: "Return: Kitchen → Godown",
  kitchen_consumption: "Used in kitchen (recipe / sale)",
  wastage: "Wastage / loss",
  adjustment: "Warehouse adjust (+/−)",
};

export const STOCK_FLOW_WHERE: Record<
  StockFlowEventType,
  { from: string; to: string }
> = {
  purchase_in: loc("purchase_in"),
  import_to_kitchen: loc("import_to_kitchen"),
  return_to_godown: loc("return_to_godown"),
  kitchen_consumption: loc("kitchen_consumption"),
  wastage: loc("wastage"),
  adjustment: loc("adjustment"),
};

/** Poori restaurant ingredient kahani — default order (A se B chain). */
export const STOCK_FLOW_LIFECYCLE_STEPS = [
  { id: "supplier", label: "Supplier", ur: "Supplier" },
  { id: "godown", label: INGREDIENT_GODOWN_NAME, ur: "Godown / warehouse" },
  { id: "kitchen", label: KITCHEN_STORE_NAME, ur: "Kitchen store" },
  { id: "use", label: "Production / sold", ur: "Recipe / customer" },
] as const;

/** Roman Urdu one-liner: kahan se shuru, kahan tak. */
export const STOCK_FLOW_JOURNEY_UR: Record<StockFlowEventType, string> = {
  purchase_in: "Khareed se warehouse me aaya",
  import_to_kitchen: "Godown se kitchen me issue",
  return_to_godown: "Kitchen se wapas godown",
  kitchen_consumption: "Kitchen se dish / order par use",
  wastage: "Kitchen se waste / loss",
  adjustment: "Stock correction",
};

export type StockFlowJourneyText = {
  from: string;
  to: string;
  shortAB: string;
  sentenceUr: string;
  type: StockFlowEventType;
};

export function describeStockFlowJourney(
  e: Pick<
    StockFlowEvent,
    "type" | "locationFrom" | "locationTo" | "qty" | "unit" | "signedQty"
  >,
  opts?: { variants?: IngredientPackingVariant[] | null }
): StockFlowJourneyText {
  const from = e.locationFrom || "—";
  const to = e.locationTo || "—";
  const sign =
    e.type === "adjustment" && e.signedQty != null && e.signedQty < 0 ? "−" : "+";
  const qtyLabel =
    e.qty > 0
      ? ingredientStockSingleLine(e.qty, e.unit, opts?.variants ?? null)
      : "";
  const qtyPart = qtyLabel ? `${sign}${qtyLabel} ` : "";
  const adjNote =
    e.type === "adjustment" && e.signedQty != null
      ? e.signedQty > 0
        ? " (zyada / count in)"
        : " (kam / count out)"
      : "";
  return {
    from,
    to,
    type: e.type,
    shortAB: `${from} → ${to}`,
    sentenceUr: `${qtyPart}${from} se shuru → ${to} tak (${STOCK_FLOW_JOURNEY_UR[e.type]}${adjNote})`,
  };
}

function flowDelta(type: StockFlowEventType, qty: number): number {
  switch (type) {
    case "purchase_in":
      return qty;
    case "import_to_kitchen":
    case "kitchen_consumption":
      return -qty;
    case "return_to_godown":
      return qty;
    case "wastage":
    case "adjustment":
      return 0;
    default:
      return 0;
  }
}

export type ProductFlowLine = StockFlowEvent & {
  balanceAfter: number;
  delta: number;
};

export type ProductFlowLedger = {
  productId: string;
  productName: string;
  productCode: string | null;
  unit: string | null;
  lines: ProductFlowLine[];
  totals: StockFlowItemSummary;
};

/** One ingredient, full story: every step in time order + running net for the period. */
export function buildProductFlowLedgers(
  events: StockFlowEvent[]
): ProductFlowLedger[] {
  const byProduct = new Map<string, StockFlowEvent[]>();
  for (const e of events) {
    const list = byProduct.get(e.productId) ?? [];
    list.push(e);
    byProduct.set(e.productId, list);
  }

  const ledgers: ProductFlowLedger[] = [];

  for (const [productId, evs] of byProduct) {
    const sorted = [...evs].sort(
      (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime()
    );
    let balance = 0;
    const lines: ProductFlowLine[] = sorted.map((e) => {
      const delta =
        e.type === "adjustment" && e.signedQty != null
          ? e.signedQty
          : flowDelta(e.type, e.qty);
      balance += delta;
      return { ...e, delta, balanceAfter: balance };
    });

    const totals = summarizeStockFlowByItem(evs).find(
      (s) => s.productId === productId
    ) ?? {
      productId,
      productName: sorted[0]?.productName ?? "—",
      unit: sorted[0]?.unit ?? null,
      purchaseIn: 0,
      importKitchen: 0,
      returnGodown: 0,
      kitchenConsumed: 0,
      wastage: 0,
      adjustment: 0,
      netIn: 0,
    };

    ledgers.push({
      productId,
      productName: sorted[0]?.productName ?? "—",
      productCode: sorted[0]?.productCode ?? null,
      unit: sorted[0]?.unit ?? null,
      lines,
      totals,
    });
  }

  ledgers.sort((a, b) => a.productName.localeCompare(b.productName));
  return ledgers;
}

export type IngredientDayTotals = {
  productId: string;
  productName: string;
  productCode: string | null;
  unit: string | null;
  /** Purchase receive → godown. */
  purchaseGodown: number;
  /** Purchase receive direct → kitchen. */
  purchaseKitchenDirect: number;
  importKitchen: number;
  returnGodown: number;
  kitchenConsumed: number;
  wastage: number;
  adjustment: number;
  lines: StockFlowEvent[];
};

export type DailyStockFlowSnapshot = {
  dayKey: string;
  dayLabel: string;
  ingredients: IngredientDayTotals[];
  consumptionLines: StockFlowEvent[];
  warehouseInLines: StockFlowEvent[];
  transferLines: StockFlowEvent[];
};

function emptyIngredientDay(
  e: StockFlowEvent
): IngredientDayTotals {
  return {
    productId: e.productId,
    productName: e.productName,
    productCode: e.productCode,
    unit: e.unit,
    purchaseGodown: 0,
    purchaseKitchenDirect: 0,
    importKitchen: 0,
    returnGodown: 0,
    kitchenConsumed: 0,
    wastage: 0,
    adjustment: 0,
    lines: [],
  };
}

/**
 * Per calendar day: har ingredient ka alag in/out + kitchen use (order detail events).
 */
export function buildDailyStockFlowSnapshots(
  events: StockFlowEvent[]
): DailyStockFlowSnapshot[] {
  const dayMap = new Map<
    string,
    {
      ingredients: Map<string, IngredientDayTotals>;
      consumption: StockFlowEvent[];
      warehouseIn: StockFlowEvent[];
      transfers: StockFlowEvent[];
    }
  >();

  for (const e of events) {
    const dayKey = e.at.slice(0, 10);
    let bucket = dayMap.get(dayKey);
    if (!bucket) {
      bucket = {
        ingredients: new Map(),
        consumption: [],
        warehouseIn: [],
        transfers: [],
      };
      dayMap.set(dayKey, bucket);
    }

    let ing = bucket.ingredients.get(e.productId);
    if (!ing) {
      ing = emptyIngredientDay(e);
      bucket.ingredients.set(e.productId, ing);
    }
    ing.lines.push(e);

    switch (e.type) {
      case "purchase_in":
        bucket.warehouseIn.push(e);
        if (e.locationTo === KITCHEN_STORE_NAME) {
          ing.purchaseKitchenDirect += e.qty;
        } else {
          ing.purchaseGodown += e.qty;
        }
        break;
      case "import_to_kitchen":
        bucket.transfers.push(e);
        ing.importKitchen += e.qty;
        break;
      case "return_to_godown":
        bucket.transfers.push(e);
        ing.returnGodown += e.qty;
        break;
      case "kitchen_consumption":
        bucket.consumption.push(e);
        ing.kitchenConsumed += e.qty;
        break;
      case "wastage":
        ing.wastage += e.qty;
        break;
      case "adjustment":
        ing.adjustment += e.signedQty ?? -e.qty;
        break;
    }
  }

  const out: DailyStockFlowSnapshot[] = [];
  for (const [dayKey, bucket] of dayMap) {
    const ingredients = [...bucket.ingredients.values()].sort((a, b) =>
      a.productName.localeCompare(b.productName)
    );
    out.push({
      dayKey,
      dayLabel: dayKey,
      ingredients,
      consumptionLines: bucket.consumption.sort(
        (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime()
      ),
      warehouseInLines: bucket.warehouseIn.sort(
        (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime()
      ),
      transferLines: bucket.transfers.sort(
        (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime()
      ),
    });
  }

  out.sort((a, b) => b.dayKey.localeCompare(a.dayKey));
  return out;
}