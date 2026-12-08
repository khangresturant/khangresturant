"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpFromLine,
  ChefHat,
  History,
  BarChart3,
  LayoutGrid,
  Loader2,
  Package,
  Plus,
  Minus,
  RefreshCw,
  SlidersHorizontal,
  Truck,
  Warehouse,
} from "lucide-react";
import { useShop } from "@/context/ShopContext";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { IngredientWarehouseWorkflowBanner } from "@/components/restaurant/IngredientWarehouseWorkflowBanner";
import { IngredientStockFlowPanel } from "@/components/restaurant/IngredientStockFlowPanel";
import { IngredientQtyDisplay } from "@/components/restaurant/IngredientQtyDisplay";
import {
  ingredientStockSingleLine,
  ingredientStockValue,
  ingredientUnitCostDisplayLines,
  resolveIngredientBookWac,
} from "@/lib/inventory/ingredient-stock-display";
import { notifyLeadersAfterSuccess } from "@/lib/notifications/client-emit";
import { buildWarehouseIngredientTransferNotification } from "@/lib/notifications/builders";
import {
  INGREDIENT_GODOWN_NAME,
  KITCHEN_STORE_NAME,
  RESTAURANT_INGREDIENT_GODOWN_ENABLED,
  availableToTransferFromWarehouse,
  ensureRestaurantWarehouses,
  executeIngredientWarehouseTransfer,
  executeIngredientBinAdjustment,
  findIngredientGodown,
  findKitchenStore,
  parseIngredientAdjustmentNotes,
  quantityAtWarehouse,
  warehouseBinQty,
  reconcileIngredientBinsToBook,
  type StockRow,
  type WarehouseRow,
  type IngredientAdjustmentBin,
  type WarehouseTransferDirection,
} from "@/lib/warehouse/ingredient-warehouse";
type ProductVariantRow = {
  id: string;
  packing_name: string;
  pack_size: number | null;
  is_packing: boolean | null;
  purchase_price?: number | null;
};

type IngredientProduct = {
  id: string;
  name: string;
  code: string | null;
  unit: string | null;
  current_stock: number;
  purchase_price_single?: number | null;
  min_stock_level?: number | null;
  is_ingredient?: boolean | null;
  product_variants?: ProductVariantRow[];
};

type StockLocationFilter =
  | "all"
  | "godown"
  | "kitchen"
  | "any_stock"
  | "low";

function formatRs(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return `Rs ${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function formatQty(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 1000) / 1000;
  return rounded % 1 === 0 ? String(rounded) : rounded.toFixed(2);
}

function IngredientCostCell({
  unitCost,
  unit,
  variants,
}: {
  unitCost: number;
  unit?: string | null;
  variants?: ProductVariantRow[] | null;
}) {
  const lines = ingredientUnitCostDisplayLines(unitCost, unit, variants);
  return (
    <div className="leading-tight text-right">
      <div className="font-mono">{lines.primary}</div>
      {lines.secondary ? (
        <div className="text-[10px] font-semibold text-slate-500 mt-0.5">{lines.secondary}</div>
      ) : null}
    </div>
  );
}

type TransferLog = {
  id: string;
  created_at: string | null;
  notes: string | null;
  product_id?: string | null;
  products?: { name: string } | { name: string }[] | null;
};

type DeskTab = "overview" | "transfer" | "history" | "flow";

export default function RestaurantIngredientWarehousePage() {
  const { shopId, userId, userName } = useShop();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [warehouses, setWarehouses] = useState<WarehouseRow[]>([]);
  const [ingredients, setIngredients] = useState<IngredientProduct[]>([]);
  const [stockRows, setStockRows] = useState<StockRow[]>([]);
  const [transferLogs, setTransferLogs] = useState<TransferLog[]>([]);
  const [deskTab, setDeskTab] = useState<DeskTab>("overview");
  const [searchFilter, setSearchFilter] = useState("");
  const [locationFilter, setLocationFilter] =
    useState<StockLocationFilter>("all");
  const [direction, setDirection] =
    useState<WarehouseTransferDirection>("godown_to_kitchen");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState(0);
  const [notes, setNotes] = useState("");
  const [adjustBin, setAdjustBin] = useState<IngredientAdjustmentBin>("godown");
  const [adjustMode, setAdjustMode] = useState<"in" | "out">("in");
  const [adjustQty, setAdjustQty] = useState(0);
  const [adjustNote, setAdjustNote] = useState("");

  const godown = useMemo(() => findIngredientGodown(warehouses), [warehouses]);
  const kitchen = useMemo(() => findKitchenStore(warehouses), [warehouses]);
  const godownId = godown?.id ?? "";
  const kitchenId = kitchen?.id ?? "";

  const productMap = useMemo(
    () => new Map(ingredients.map((p) => [p.id, p])),
    [ingredients]
  );

  const stockMatrixAll = useMemo(() => {
    if (!godownId || !kitchenId) return [];
    const q = searchFilter.trim().toLowerCase();
    return ingredients
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          (p.code || "").toLowerCase().includes(q)
      )
      .map((p) => {
        const unitCost = resolveIngredientBookWac(
          p.purchase_price_single,
          p.product_variants
        );
        const godownBinQty = warehouseBinQty(p.id, godownId, stockRows);
        const kitchenBinQty = warehouseBinQty(p.id, kitchenId, stockRows);
        /** Transfer-available (includes unallocated on godown side). */
        const godownQty = quantityAtWarehouse(
          p.id,
          godownId,
          p.current_stock ?? 0,
          stockRows,
          godownId
        );
        const kitchenQty = quantityAtWarehouse(
          p.id,
          kitchenId,
          p.current_stock ?? 0,
          stockRows,
          godownId
        );
        const totalLocated =
          Math.round((godownBinQty + kitchenBinQty) * 1000) / 1000;
        const bookStock = Number(p.current_stock ?? 0);
        const unlocatedQty = Math.round((bookStock - totalLocated) * 1000) / 1000;
        const hasMismatch = Math.abs(unlocatedQty) > 0.001;
        const minLevel = Number(p.min_stock_level ?? 0);
        const isLow =
          minLevel > 0
            ? totalLocated < minLevel
            : totalLocated <= 0 && bookStock <= 0;
        return {
          product: p,
          godownQty: godownBinQty,
          kitchenQty: kitchenBinQty,
          godownTransferAvail: godownQty,
          kitchenTransferAvail: kitchenQty,
          totalLocated,
          unitCost,
          godownValue: ingredientStockValue(godownBinQty, unitCost),
          kitchenValue: ingredientStockValue(kitchenBinQty, unitCost),
          bookStock,
          unlocatedQty,
          hasMismatch,
          isLow,
        };
      });
  }, [ingredients, godownId, kitchenId, stockRows, searchFilter]);

  const stockMatrix = useMemo(() => {
  }, [ingredients, godownId, kitchenId, stockRows, searchFilter, showGodown]);
      switch (locationFilter) {
        case "godown":
          return row.godownQty > 0;
        case "kitchen":
          return row.kitchenQty > 0;
          return showGodown && row.godownQty > 0;
        case "kitchen":
          return row.kitchenQty > 0;
        case "any_stock":
          return showGodown
            ? row.godownQty > 0 || row.kitchenQty > 0
            : row.kitchenQty > 0;
        default:
          return true;
      }
    });
    return rows.sort(
      (a, b) => b.totalLocated - a.totalLocated || a.product.name.localeCompare(b.product.name)
    );
  }, [stockMatrixAll, locationFilter]);

  const productOptions = useMemo(() => {
  }, [stockMatrixAll, locationFilter, showGodown]);
      direction === "godown_to_kitchen" ? godownId : kitchenId;
    return ingredients
      .filter((p) => {
        if (!fromId) return true;
        const avail = availableToTransferFromWarehouse(
          p.id,
          fromId,
          p.current_stock ?? 0,
          stockRows,
          godownId
        );
        return avail > 0;
      })
      .map((p) => ({
        value: p.id,
        label: `${p.name}${p.code ? ` (${p.code})` : ""}`,
      }));
  }, [ingredients, direction, godownId, kitchenId, stockRows]);

  const kpiGodownSkus = stockMatrixAll.filter((r) => r.godownQty > 0).length;
  const kpiKitchenSkus = stockMatrixAll.filter((r) => r.kitchenQty > 0).length;
  const kpiGodownUnits = stockMatrixAll.reduce((s, r) => s + r.godownQty, 0);
  const kpiKitchenUnits = stockMatrixAll.reduce((s, r) => s + r.kitchenQty, 0);
  const kpiGodownValue = stockMatrixAll.reduce((s, r) => s + r.godownValue, 0);
  const kpiKitchenValue = stockMatrixAll.reduce((s, r) => s + r.kitchenValue, 0);
  const kpiIngredientCount = ingredients.length;
  const kpiBookUnits = stockMatrixAll.reduce((s, r) => s + r.bookStock, 0);
  const kpiLocatedUnits = stockMatrixAll.reduce((s, r) => s + r.totalLocated, 0);
  const kpiMismatchSkus = stockMatrixAll.filter((r) => r.hasMismatch).length;
  const kpiBookValue = stockMatrixAll.reduce(
    (s, r) => s + ingredientStockValue(r.bookStock, r.unitCost),
    0
  );

  const visibleTotals = useMemo(() => {
    return stockMatrix.reduce(
      (acc, row) => ({
        godownQty: acc.godownQty + row.godownQty,
        kitchenQty: acc.kitchenQty + row.kitchenQty,
        godownValue: acc.godownValue + row.godownValue,
        kitchenValue: acc.kitchenValue + row.kitchenValue,
      }),
      { godownQty: 0, kitchenQty: 0, godownValue: 0, kitchenValue: 0 }
    );
  }, [stockMatrix]);

  useEffect(() => {
    if (!productId) return;
    const stillValid = productOptions.some((o) => o.value === productId);
    if (!stillValid) setProductId("");
  }, [productOptions, productId, direction]);

  const fromWarehouseId =
    direction === "godown_to_kitchen" ? godownId : kitchenId;
  const availableAtSource =
    productId && fromWarehouseId
      ? availableToTransferFromWarehouse(
          productId,
          fromWarehouseId,
          productMap.get(productId)?.current_stock ?? 0,
          stockRows,
          godownId
        )
      : 0;

  const loadData = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    try {
      const wh = await ensureRestaurantWarehouses(supabase, shopId);
      setWarehouses(wh);

      const selectRich =
        "id, name, code, unit, current_stock, purchase_price_single, min_stock_level, is_ingredient, product_variants(id, packing_name, pack_size, is_packing, purchase_price)";
      const selectBase =
        "id, name, code, unit, current_stock, purchase_price_single, min_stock_level, product_variants(id, packing_name, pack_size, is_packing, purchase_price)";
      let productsRes = await supabase
        .from("products")
        .select(selectRich)
        .eq("shop_id", shopId)
        .eq("is_ingredient", true)
        .order("name");

      if (productsRes.error?.message?.includes("is_ingredient")) {
        productsRes = await supabase
          .from("products")
          .select(selectBase)
          .eq("shop_id", shopId)
          .order("name");
      }

      if (productsRes.error) throw productsRes.error;

      const raw = (productsRes.data ?? []) as IngredientProduct[];
      const hasIngredientColumn = raw.some((p) => p.is_ingredient != null);
      const rows = raw.filter((p) => {
        if (!hasIngredientColumn) return true;
        if (p.is_ingredient === false) return false;
        return p.is_ingredient === true;
      });

      const [stockRes, logsRes] = await Promise.all([
        supabase
          .from("stock")
          .select("id, product_id, warehouse_id, quantity_single")
          .eq("shop_id", shopId),
        supabase
          .from("stock_adjustments")
          .select("id, created_at, notes, product_id, products(name)")
          .eq("shop_id", shopId)
          .in("reason", ["transfer", "ingredient_adjustment"])
          .order("created_at", { ascending: false })
          .limit(100),
      ]);

      if (stockRes.error) throw stockRes.error;
      if (logsRes.error) throw logsRes.error;

      setIngredients(rows);
      setStockRows((stockRes.data ?? []) as StockRow[]);
      setTransferLogs((logsRes.data ?? []) as TransferLog[]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      toast.error("Could not load warehouse data: " + msg);
    } finally {
      setLoading(false);
    }
  }, [shopId, supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!shopId || typeof window === "undefined" || !("BroadcastChannel" in window)) {
      return;
    }
    const bc = new BroadcastChannel("theaccounts_inventory_channel");
    bc.onmessage = (ev: MessageEvent<{ type?: string; shopId?: string }>) => {
      if (ev.data?.type === "PURCHASE_SAVED" && ev.data.shopId === shopId) {
        void loadData();
      }
    };
    return () => bc.close();
  }, [shopId, loadData]);

  useEffect(() => {
    if (!shopId) return;
    const channel = supabase
      .channel(`warehouse-desk-${shopId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "stock", filter: `shop_id=eq.${shopId}` },
        () => {
          void loadData();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "stock_adjustments",
          filter: `shop_id=eq.${shopId}`,
        },
        () => {
          void loadData();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products", filter: `shop_id=eq.${shopId}` },
        () => {
          loadData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [shopId, supabase, loadData]);

  const openTransfer = (
    pid: string,
    dir: WarehouseTransferDirection
  ) => {
    setProductId(pid);
    setDirection(dir);
    setQuantity(0);
    setNotes("");
    setDeskTab("transfer");
  };

  const openAdjust = (pid: string, bin: IngredientAdjustmentBin) => {
    setProductId(pid);
    setAdjustBin(bin);
    setAdjustMode("in");
    setAdjustQty(0);
    setAdjustNote("");
    setDeskTab("transfer");
  };

  const handleAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopId || !godownId || !kitchenId) {
      toast.error("Warehouses not ready.");
      return;
    }
    if (!productId) {
      toast.error("Select an ingredient.");
      return;
    }
    if (adjustQty <= 0) {
      toast.error("Enter a valid quantity.");
      return;
    }

    const product = productMap.get(productId);
    const signedDelta = adjustMode === "in" ? adjustQty : -adjustQty;

    setSubmitting(true);
    try {
      await executeIngredientBinAdjustment(supabase, {
        shopId,
        productId,
        bin: adjustBin,
        signedDelta,
        godownId,
        kitchenId,
        productCurrentStock: product?.current_stock ?? 0,
        stockRows,
        userNote: adjustNote,
      });

      toast.success(
        adjustMode === "in"
          ? `Stock increased in ${adjustBin === "godown" ? INGREDIENT_GODOWN_NAME : KITCHEN_STORE_NAME}.`
          : `Stock decreased in ${adjustBin === "godown" ? INGREDIENT_GODOWN_NAME : KITCHEN_STORE_NAME}.`
      );
      setAdjustQty(0);
      setAdjustNote("");
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Adjustment failed";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopId || !godownId || !kitchenId) {
      toast.error("Warehouses not ready.");
      return;
    }
    if (!productId) {
      toast.error("Select an ingredient.");
      return;
    }
    if (quantity <= 0) {
      toast.error("Enter a valid quantity.");
      return;
    }

    const product = productMap.get(productId);
    const fromLabel =
      direction === "godown_to_kitchen"
        ? godown?.name ?? INGREDIENT_GODOWN_NAME
        : kitchen?.name ?? KITCHEN_STORE_NAME;
    const toLabel =
      direction === "godown_to_kitchen"
        ? kitchen?.name ?? KITCHEN_STORE_NAME
        : godown?.name ?? INGREDIENT_GODOWN_NAME;

    setSubmitting(true);
    try {
      await executeIngredientWarehouseTransfer(supabase, {
        shopId,
        productId,
        quantity,
        direction,
        godownId,
        kitchenId,
        productCurrentStock: product?.current_stock ?? 0,
        stockRows,
        fromLabel,
        toLabel,
        notes,
      });

      notifyLeadersAfterSuccess(
        buildWarehouseIngredientTransferNotification({
          shopId,
          actorUserId: userId,
          actorName: userName,
          productId,
          productName: product?.name,
          quantity,
          fromLabel,
          toLabel,
          direction,
        })
      );

      toast.success(
        direction === "godown_to_kitchen"
          ? "Imported to kitchen inventory."
          : "Returned to godown."
      );
      setQuantity(0);
      setNotes("");
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Transfer failed";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const formatLogProduct = (log: TransferLog) => {
    const p = log.products;
    if (!p) return "—";
    if (Array.isArray(p)) return p[0]?.name ?? "—";
    return p.name;
  };

  const formatLogNotes = (log: TransferLog) => {
    const product = log.product_id ? productMap.get(log.product_id) : undefined;
    const notes = log.notes || "";
    if (product) {
      const parsed = parseIngredientAdjustmentNotes(notes);
      if (parsed.delta != null && Number.isFinite(parsed.delta)) {
        const qtyLabel = ingredientStockSingleLine(
          Math.abs(parsed.delta),
          product.unit,
          product.product_variants
        );
        const sign = parsed.delta >= 0 ? "+" : "−";
        const bin =
          parsed.bin === "kitchen"
            ? KITCHEN_STORE_NAME
            : parsed.bin === "godown"
              ? INGREDIENT_GODOWN_NAME
              : "warehouse";
        const user = notes
          .replace(/\[ING_WH_ADJ\][\s\S]*/i, "")
          .replace(/^Adjustment\s*\([^)]*\):\s*[+-]?\d+(\.\d+)?\s*—\s*/i, "")
          .trim();
        return `${sign}${qtyLabel} (${bin})${user ? ` — ${user}` : ""}`;
      }
      const transferM = notes.match(/:\s*(\d+(?:\.\d+)?)\s+unit\(s\)/i);
      if (transferM) {
        const qty = Number(transferM[1]);
        const qtyLabel = ingredientStockSingleLine(
          qty,
          product.unit,
          product.product_variants
        );
        return notes.replace(transferM[0].trim(), qtyLabel);
      }
    }
    return notes || "—";
  };

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-9 w-9 animate-spin text-amber-600" />
      </div>
    );
  }

  return (
    <div className="space-y-5 font-sans text-slate-800 max-w-6xl mx-auto pb-10">
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4"
      >
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <span className="p-2.5 bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl text-white shadow-md">
              <Warehouse className="h-6 w-6" />
            </span>
            Ingredient Warehouse Desk
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Godown vs kitchen quantities with WAC cost. Filter by location; purchase can land
            in godown or direct to kitchen.
          </p>
            {showGodown
              ? "Godown vs kitchen quantities with WAC cost. Filter by location; purchase can land in godown or direct to kitchen."
              : "Kitchen store quantities with WAC cost. Purchases add stock directly to the kitchen."}
          <Link href="/dashboard/purchase">
            <Button variant="outline" size="sm" className="rounded-xl">
              <Truck className="h-4 w-4 mr-1.5" />
              Purchase
            </Button>
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void loadData();
            }}
            className="rounded-xl"
          >
            <RefreshCw className="h-4 w-4 mr-1.5" />
            Refresh
          </Button>
          {kpiMismatchSkus > 0 && godownId && kitchenId ? (
            <Button
              variant="default"
              size="sm"
              className="rounded-xl bg-amber-600 hover:bg-amber-700"
              disabled={loading}
              onClick={async () => {
                if (!shopId) return;
                setLoading(true);
                try {
                  let fixed = 0;
                  for (const p of ingredients) {
                    const r = await reconcileIngredientBinsToBook(
                      supabase,
                      shopId,
                      p.id,
                      godownId,
                      kitchenId
                    );
                    if (r.adjusted) fixed += 1;
                  }
                  toast.success(
                    fixed > 0
                      ? `Fixed ${fixed} ingredient(s): bins now match book stock (purchase qty).`
                      : "Bins already match book stock."
                  );
                  await loadData();
                } catch (e: unknown) {
                  toast.error(
                    e instanceof Error ? e.message : "Could not reconcile bins"
                  );
                } finally {
                  setLoading(false);
                }
              }}
            >
              Fix bin mismatch ({kpiMismatchSkus})
            </Button>
          ) : null}
        </div>
      </motion.div>

      <details className="mb-3 rounded-xl border border-slate-200/80 bg-white/60 open:p-3">
        <summary className="cursor-pointer px-3 py-2 text-[11px] font-bold text-slate-600 list-none">
          Optional: warehouse steps guide
        </summary>
        <IngredientWarehouseWorkflowBanner activeStep={3} godownName={godown?.name} />
      </details>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          {
            label: "Total ingredients",
            value: kpiIngredientCount,
            sub: `${formatRs(kpiBookValue)} book stock value`,
            icon: Package,
          },
          {
            label: "SKUs in godown",
            value: kpiGodownSkus,
            sub: `${formatRs(kpiGodownValue)} in godown bins`,
            icon: Warehouse,
          },
          {
            label: "SKUs in kitchen",
            value: kpiKitchenSkus,
            sub: `${formatRs(kpiKitchenValue)} in kitchen bins`,
            icon: ChefHat,
          },
          {
            label: "Located (godown+kitchen)",
            value: formatQty(kpiLocatedUnits),
            sub: `vs book ${formatQty(kpiBookUnits)} units`,
            icon: LayoutGrid,
          },
          {
            label: "Location mismatches",
            value: kpiMismatchSkus,
            sub:
              kpiMismatchSkus === 0
                ? "Book qty matches bins"
                : "Book ≠ godown+kitchen — review row",
            icon: BarChart3,
          },
          {
            label: "Live warehouses",
            value: godown?.name ?? "—",
            sub: `Kitchen: ${kitchen?.name ?? "—"}`,
            icon: Warehouse,
          },
        ].map((card) => (
          <div
            key={card.label}
        ]
          .filter((card) => {
            if (showGodown) return true;
            const l = card.label.toLowerCase();
            return !l.includes("godown");
          })
          .map((card) => (
          >
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase text-slate-500">
              <card.icon className="h-3.5 w-3.5" />
              {card.label}
            </div>
            <div className="text-lg font-black text-slate-900 mt-1 truncate">
              {card.value}
            </div>
            <div className="text-[10px] text-slate-500 font-medium truncate">
              {card.sub}
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        {(
          [
            { id: "overview", label: "Dashboard / stock", icon: LayoutGrid },
            { id: "flow", label: "Stock flow (dates)", icon: BarChart3 },
            { id: "transfer", label: "Transfer", icon: ArrowRightLeft },
            { id: "history", label: "Transfer log", icon: History },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
        )
          .filter((tab) =>
            showGodown ? true : tab.id !== "transfer" && tab.id !== "history"
          )
          .map((tab) => (
            onClick={() => setDeskTab(tab.id)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              deskTab === tab.id
                ? "bg-white text-amber-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <tab.icon className="h-3.5 w-3.5" />
            {tab.label}
          </button>
        ))}
      </div>

      {deskTab === "overview" && (
        <>
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 space-y-3">
            <div className="flex flex-wrap gap-3 items-center justify-between">
              <h2 className="text-sm font-black text-slate-900">
                Godown vs kitchen inventory
              </h2>
              <Input
                {showGodown ? "Godown vs kitchen inventory" : "Kitchen inventory"}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search name or code…"
                className="h-9 w-56 text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "All ingredients (default)" },
                  { id: "any_stock", label: "With bin stock" },
                  { id: "godown", label: "In godown" },
                  { id: "kitchen", label: "In kitchen" },
                  { id: "low", label: "Low / empty" },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
              )
                .filter((chip) => showGodown || chip.id !== "godown")
                .map((chip) => (
                  onClick={() => setLocationFilter(chip.id)}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-bold border transition-all ${
                    locationFilter === chip.id
                      ? "bg-amber-600 text-white border-amber-700"
                      : "bg-white text-slate-600 border-slate-200 hover:border-amber-300"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
              <span className="text-[10px] text-slate-500 font-semibold self-center ml-auto">
                {stockMatrix.length} row(s)
              </span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wide text-[10px]">
                <tr>
                  <th className="text-left p-3">Ingredient</th>
                  <th className="text-left p-3">Code</th>
                  <th className="text-right p-3">WAC (pack · book)</th>
                  <th className="text-right p-3 text-amber-800">
                    {INGREDIENT_GODOWN_NAME}
                  </th>
                  {showGodown ? (
                    <>
                  <th className="text-right p-3 text-amber-800">
                    {INGREDIENT_GODOWN_NAME}
                  </th>
                  <th className="text-right p-3 text-amber-700">Godown value</th>
                    </>
                  ) : null}
                  <th className="text-right p-3 text-orange-700">Kitchen value</th>
                  <th className="text-right p-3">Located total</th>
                  <th className="text-right p-3">Book qty</th>
                  <th className="text-right p-3">Unallocated</th>
                  <th className="text-right p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {stockMatrix.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="p-8 text-center text-slate-400">
                      No rows for this filter — try another filter or purchase ingredients.
                    </td>
                    <td colSpan={showGodown ? 11 : 9} className="p-8 text-center text-slate-400">
                ) : (
                  stockMatrix.map(
                    ({
                      product,
                      godownQty,
                      kitchenQty,
                      unitCost,
                      godownValue,
                      kitchenValue,
                      bookStock,
                      totalLocated,
                      unlocatedQty,
                      hasMismatch,
                      isLow,
                    }) => (
                    <tr
                      key={product.id}
                      className={`border-t border-slate-100 hover:bg-slate-50/80 ${
                        isLow ? "bg-rose-50/40" : hasMismatch ? "bg-amber-50/50" : ""
                      }`}
                    >
                      <td className="p-3 font-semibold text-slate-900">
                        {product.name}
                        {isLow ? (
                          <span className="ml-1.5 text-[9px] font-black uppercase text-rose-600">
                            Low
                          </span>
                        ) : null}
                        {hasMismatch ? (
                          <span className="ml-1.5 text-[9px] font-black uppercase text-amber-700">
                            Bin mismatch
                          </span>
                        ) : null}
                      </td>
                      <td className="p-3 font-mono text-slate-500">
                        {product.code || "—"}
                      </td>
                      <td className="p-3 text-slate-700">
                        <IngredientCostCell
                          unitCost={unitCost}
                          unit={product.unit}
                          variants={product.product_variants}
                        />
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-amber-900">
                        <IngredientQtyDisplay
                          qty={godownQty}
                      {showGodown ? (
                        <>
                      <td className="p-3 text-right font-mono font-bold text-amber-900">
                        <IngredientQtyDisplay
                          qty={godownQty}
                          unit={product.unit}
                          variants={product.product_variants}
                          warehouse
                          secondaryClassName="text-[10px] font-semibold text-amber-800/90 mt-0.5 tabular-nums"
                        />
                      </td>
                      <td className="p-3 text-right font-mono text-amber-800 text-[11px]">
                        {formatRs(godownValue)}
                      </td>
                        </>
                      ) : null}
                          unit={product.unit}
                          variants={product.product_variants}
                          warehouse
                          secondaryClassName="text-[10px] font-semibold text-orange-800/90 mt-0.5 tabular-nums"
                        />
                      </td>
                      <td className="p-3 text-right font-mono text-orange-800 text-[11px]">
                        {formatRs(kitchenValue)}
                      </td>
                      <td className="p-3 text-right font-mono font-semibold text-slate-800">
                        <IngredientQtyDisplay
                          qty={totalLocated}
                          unit={product.unit}
                          variants={product.product_variants}
                          warehouse
                        />
                      </td>
                      <td className="p-3 text-right font-mono text-slate-600">
                        <IngredientQtyDisplay
                          qty={bookStock}
                          unit={product.unit}
                          variants={product.product_variants}
                          warehouse
                        />
                      </td>
                      <td
                        className={`p-3 text-right font-mono font-bold ${
                          hasMismatch ? "text-amber-800" : "text-slate-400"
                        }`}
                      >
                        <IngredientQtyDisplay
                          qty={unlocatedQty}
                          unit={product.unit}
                          variants={product.product_variants}
                          warehouse
                        />
                      </td>
                      <td className="p-3">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            size="sm"
                          {showGodown ? (
                            <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={godownQty <= 0}
                            onClick={() =>
                              openTransfer(product.id, "godown_to_kitchen")
                            }
                            className="h-8 text-[10px] font-bold rounded-lg"
                            title="Import to kitchen"
                          >
                            <ArrowDownToLine className="h-3 w-3 mr-1" />
                            Import
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={kitchenQty <= 0}
                            onClick={() =>
                              openTransfer(product.id, "kitchen_to_godown")
                            }
                            className="h-8 text-[10px] font-bold rounded-lg"
                            title="Return to godown"
                          >
                            <ArrowUpFromLine className="h-3 w-3 mr-1" />
                            Return
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openAdjust(product.id, "godown")}
                            className="h-8 text-[10px] font-bold rounded-lg border-violet-200 text-violet-900"
                            title="Godown stock +/- adjust"
                          >
                            <SlidersHorizontal className="h-3 w-3 mr-0.5" />
                            G±
                          </Button>
                            </>
                          ) : null}
                            variant="outline"
                            onClick={() => openAdjust(product.id, "kitchen")}
                            className="h-8 text-[10px] font-bold rounded-lg border-violet-200 text-violet-900"
                            title="Kitchen stock +/- adjust"
                          >
                            <SlidersHorizontal className="h-3 w-3 mr-0.5" />
                            K±
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                  )
                )}
              </tbody>
              {stockMatrix.length > 0 ? (
                <tfoot className="bg-slate-50 border-t border-slate-200 text-[10px] font-bold text-slate-700">
                  <tr>
                    <td className="p-3" colSpan={3}>
                      Visible totals ({stockMatrix.length} SKU
                      {stockMatrix.length === 1 ? "" : "s"})
                    </td>
                    <td className="p-3 text-right text-slate-400 text-[10px]">—</td>
                    <td className="p-3 text-right font-mono font-bold">
                      {formatRs(visibleTotals.godownValue)}
                    {showGodown ? (
                      <>
                    <td className="p-3 text-right text-slate-400 text-[10px]">—</td>
                    <td className="p-3 text-right font-mono font-bold">
                      {formatRs(visibleTotals.godownValue)}
                    </td>
                      </>
                    ) : null}
                    </td>
                    <td className="p-3" colSpan={4} />
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
          <p className="text-[9px] text-slate-500 p-3 border-t border-slate-100">
            Each qty cell is <strong>2 lines</strong>: main pack unit on top (e.g. 18.47 KG),{" "}
            <strong>Book total</strong> below in base unit (e.g. 18470 g). Values = book qty × WAC
            per book unit (small per-g costs show on cost column). Footer qty totals are not summed
            (mixed units) — only <strong>Rs values</strong> are added.
          </p>
        </section>
        </>
      )}

      {deskTab === "transfer" && (
        <section className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <motion.form
            onSubmit={handleTransfer}
            className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5"
          >
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <ArrowRightLeft className="text-amber-600" size={18} />
              Transfer between locations
            </h2>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDirection("godown_to_kitchen")}
                className={`rounded-xl border p-3 text-left text-xs transition-all ${
                  direction === "godown_to_kitchen"
                    ? "border-amber-500 bg-amber-50 ring-2 ring-amber-200"
                    : "border-slate-200 hover:border-amber-300"
                }`}
              >
                <div className="font-black text-amber-900 flex items-center gap-1">
                  <ArrowDownToLine className="h-4 w-4" />
                  Import to kitchen
                </div>
                <p className="text-slate-600 mt-1 font-medium">
                  Godown → Kitchen (for prep / service)
                </p>
              </button>
              <button
                type="button"
                onClick={() => setDirection("kitchen_to_godown")}
                className={`rounded-xl border p-3 text-left text-xs transition-all ${
                  direction === "kitchen_to_godown"
                    ? "border-orange-500 bg-orange-50 ring-2 ring-orange-200"
                    : "border-slate-200 hover:border-orange-300"
                }`}
              >
                <div className="font-black text-orange-900 flex items-center gap-1">
                  <ArrowUpFromLine className="h-4 w-4" />
                  Return to godown
                </div>
                <p className="text-slate-600 mt-1 font-medium">
                  Kitchen → Godown (unused / end of day)
                </p>
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 flex items-center justify-center gap-3 text-xs font-bold text-slate-700">
              <span className="text-amber-800">
                {direction === "godown_to_kitchen"
                  ? godown?.name
                  : kitchen?.name}
              </span>
              <ArrowRight className="h-4 w-4 text-slate-400" />
              <span className="text-orange-800">
                {direction === "godown_to_kitchen"
                  ? kitchen?.name
                  : godown?.name}
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase text-slate-500">
                Ingredient
              </label>
              <SearchableSelect
                options={productOptions}
                value={productId}
                onChange={setProductId}
                placeholder="Select ingredient…"
              />
              {productId ? (
                <p className="text-[10px] font-semibold text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>Available at source:</span>
                  <IngredientQtyDisplay
                    qty={availableAtSource}
                    unit={productMap.get(productId)?.unit}
                    variants={productMap.get(productId)?.product_variants}
                    warehouse
                    align="left"
                    className="inline-flex text-amber-900"
                  />
                  <span>
                    · WAC{" "}
                    {formatRs(
                      resolveIngredientBookWac(
                        productMap.get(productId)?.purchase_price_single,
                        productMap.get(productId)?.product_variants
                      )
                    )}
                  </span>
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase text-slate-500">
                Quantity
              </label>
              <Input
                type="number"
                min={0}
                step="any"
                value={quantity || ""}
                onChange={(e) => setQuantity(parseFloat(e.target.value) || 0)}
                className="h-10"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase text-slate-500">
                Notes
              </label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Shift / batch reference…"
                className="h-10"
              />
            </div>

            <Button
              type="submit"
              disabled={submitting || !godownId || !kitchenId}
              className={`w-full ${
                direction === "godown_to_kitchen"
                  ? "bg-amber-600 hover:bg-amber-700"
                  : "bg-orange-600 hover:bg-orange-700"
              }`}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : direction === "godown_to_kitchen" ? (
                "Confirm import to kitchen"
              ) : (
                "Confirm return to godown"
              )}
            </Button>
          </motion.form>

          <motion.form
            onSubmit={handleAdjustment}
            className="lg:col-span-3 rounded-2xl border border-violet-200 bg-white p-6 shadow-sm space-y-4"
          >
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <SlidersHorizontal className="text-violet-600" size={18} />
              Stock adjustment (+ / −) — godown ya kitchen
            </h2>
            <p className="text-[10px] text-slate-600 font-medium">
              Count correction / wastage fix yahan karein. Menu / products se stock edit band hai — flow
              report mein <strong>ADJ+</strong> / <strong>ADJ−</strong> dikhega.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAdjustBin("godown")}
                className={`rounded-xl border p-3 text-left text-xs ${
                  adjustBin === "godown"
                    ? "border-amber-500 bg-amber-50 ring-2 ring-amber-200"
                    : "border-slate-200"
                }`}
              >
                <span className="font-black text-amber-900">{INGREDIENT_GODOWN_NAME}</span>
              </button>
              <button
                type="button"
                onClick={() => setAdjustBin("kitchen")}
                className={`rounded-xl border p-3 text-left text-xs ${
                  adjustBin === "kitchen"
                    ? "border-orange-500 bg-orange-50 ring-2 ring-orange-200"
                    : "border-slate-200"
                }`}
              >
                <span className="font-black text-orange-900">{KITCHEN_STORE_NAME}</span>
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAdjustMode("in")}
                className={`flex-1 flex items-center justify-center gap-1 rounded-xl border py-2 text-xs font-bold ${
                  adjustMode === "in"
                    ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                <Plus className="h-4 w-4" /> Zyada (+)
              </button>
              <button
                type="button"
                onClick={() => setAdjustMode("out")}
                className={`flex-1 flex items-center justify-center gap-1 rounded-xl border py-2 text-xs font-bold ${
                  adjustMode === "out"
                    ? "border-rose-500 bg-rose-50 text-rose-900"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                <Minus className="h-4 w-4" /> Kam (−)
              </button>
            </div>

            <SearchableSelect
              options={productOptions}
              value={productId}
              onChange={setProductId}
              placeholder="Ingredient select…"
            />

            <Input
              type="number"
              min={0}
              step="any"
              value={adjustQty || ""}
              onChange={(e) => setAdjustQty(parseFloat(e.target.value) || 0)}
              placeholder="Quantity"
              className="h-10"
            />

            <Input
              value={adjustNote}
              onChange={(e) => setAdjustNote(e.target.value)}
              placeholder="Reason — e.g. physical count, spill…"
              className="h-10"
            />

            <Button
              type="submit"
              disabled={submitting || !godownId || !kitchenId}
              className="w-full bg-violet-700 hover:bg-violet-800"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Save adjustment"
              )}
            </Button>
          </motion.form>

          <motion.div
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            className="lg:col-span-2 rounded-2xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-5 text-xs space-y-4"
          >
            <h3 className="font-black text-slate-800">Rules</h3>
            <ul className="space-y-2 text-slate-600 font-medium list-disc pl-4">
              <li>Purchases default to godown; use <strong>Kitchen (direct)</strong> on purchase for outside delivery.</li>
              <li>Otherwise kitchen qty comes from import godown → kitchen.</li>
              <li>Return moves qty back without changing purchase WAC.</li>
              <li>
                <strong>Adjust +/-</strong> only here (godown or kitchen) — shows in stock flow as A → B.
              </li>
              <li>Ingredient qty is not edited from Menu / Products form.</li>
            </ul>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full text-[10px] font-bold"
              onClick={() => setDeskTab("flow")}
            >
              Open stock flow report →
            </Button>
          </motion.div>
        </section>
      )}

      {deskTab === "flow" && <IngredientStockFlowPanel />}

      {deskTab === "history" && (
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h2 className="text-sm font-black text-slate-900">
              Transfers & adjustments (log)
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {transferLogs.length === 0 ? (
              <p className="p-6 text-center text-slate-400 text-xs">
                No transfers logged yet.
              </p>
            ) : (
              transferLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-4 flex flex-wrap gap-2 justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      {formatLogProduct(log)}
                    </div>
                    <div className="text-slate-600 mt-0.5 max-w-xl">
                      {formatLogNotes(log)}
                    </div>
                  </div>
                  <div className="text-slate-400 font-mono text-[10px] shrink-0">
                    {log.created_at
                      ? new Date(log.created_at).toLocaleString()
                      : "—"}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}