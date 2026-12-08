"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BarChart3, Calendar, Loader2, RefreshCw } from "lucide-react";
import { useShop } from "@/context/ShopContext";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  STOCK_FLOW_TYPE_LABEL,
  bucketStockFlowByDay,
  bucketStockFlowByMonth,
  buildDailyStockFlowSnapshots,
  buildProductFlowLedgers,
  describeStockFlowJourney,
  fetchIngredientStockFlowEvents,
  summarizeStockFlowByItem,
  type StockFlowEvent,
} from "@/lib/warehouse/stock-flow-report";
import {
  StockFlowJourneyAB,
  StockFlowLifecycleLegend,
} from "@/components/restaurant/StockFlowJourneyAB";
import { IngredientQtyDisplay } from "@/components/restaurant/IngredientQtyDisplay";
import {
  ingredientStockSingleLine,
  type IngredientPackingVariant,
} from "@/lib/inventory/ingredient-stock-display";

type DatePreset = "today" | "yesterday" | "week" | "month" | "custom";

function formatQty(n: number): string {
  const r = Math.round(n * 1000) / 1000;
  return r % 1 === 0 ? String(r) : r.toFixed(2);
}

function resolveRange(preset: DatePreset, start: string, end: string) {
  const now = new Date();
  let startStr = start;
  let endStr = end;
  if (preset === "today") {
    const d = now.toISOString().split("T")[0];
    startStr = d;
    endStr = d;
  } else if (preset === "yesterday") {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const d = y.toISOString().split("T")[0];
    startStr = d;
    endStr = d;
  } else if (preset === "week") {
    const w = new Date();
    w.setDate(w.getDate() - 7);
    startStr = w.toISOString().split("T")[0];
    endStr = now.toISOString().split("T")[0];
  } else if (preset === "month") {
    const m = new Date();
    m.setDate(m.getDate() - 30);
    startStr = m.toISOString().split("T")[0];
    endStr = now.toISOString().split("T")[0];
  }
  return {
    startIso: `${startStr}T00:00:00.000Z`,
    endIso: `${endStr}T23:59:59.999Z`,
    startStr,
    endStr,
  };
}

export function IngredientStockFlowPanel() {
  const { shopId } = useShop();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [preset, setPreset] = useState<DatePreset>("month");
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split("T")[0];
  });
  const [endDate, setEndDate] = useState(() =>
    new Date().toISOString().split("T")[0]
  );
  const [events, setEvents] = useState<StockFlowEvent[]>([]);
  const [variantMap, setVariantMap] = useState<
    Map<string, IngredientPackingVariant[]>
  >(() => new Map());
  const [itemFilter, setItemFilter] = useState("");
  const [view, setView] = useState<
    | "master"
    | "fullflow"
    | "timeline"
    | "item"
    | "daily_detail"
    | "journey"
    | "daily"
    | "monthly"
  >("daily_detail");
  const [expandedProductId, setExpandedProductId] = useState<string | null>(
    null
  );
  const [expandAllProducts, setExpandAllProducts] = useState(false);
  const [expandedDayKey, setExpandedDayKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    try {
      const { startIso, endIso } = resolveRange(preset, startDate, endDate);
      const rows = await fetchIngredientStockFlowEvents(
        supabase,
        shopId,
        startIso,
        endIso
      );
      setEvents(rows);

      const productIds = [...new Set(rows.map((r) => r.productId).filter(Boolean))];
      if (productIds.length > 0) {
        const { data: variantRows, error: varErr } = await supabase
          .from("product_variants")
          .select("product_id, packing_name, pack_size, is_packing")
          .in("product_id", productIds);
        if (varErr && !varErr.message?.includes("packing_name")) {
          throw varErr;
        }
        const next = new Map<string, IngredientPackingVariant[]>();
        for (const v of variantRows ?? []) {
          const pid = v.product_id as string;
          const list = next.get(pid) ?? [];
          list.push({
            packing_name: (v.packing_name as string) || "Pack",
            pack_size: v.pack_size as number | null,
            is_packing: v.is_packing as boolean | null,
          });
          next.set(pid, list);
        }
        setVariantMap(next);
      } else {
        setVariantMap(new Map());
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Load failed";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [shopId, supabase, preset, startDate, endDate]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredEvents = useMemo(() => {
    const q = itemFilter.trim().toLowerCase();
    if (!q) return events;
    return events.filter(
      (e) =>
        e.productName.toLowerCase().includes(q) ||
        (e.productCode || "").toLowerCase().includes(q)
    );
  }, [events, itemFilter]);

  const byItem = useMemo(
    () => summarizeStockFlowByItem(filteredEvents),
    [filteredEvents]
  );
  const byDay = useMemo(
    () => bucketStockFlowByDay(filteredEvents),
    [filteredEvents]
  );
  const byMonth = useMemo(
    () => bucketStockFlowByMonth(filteredEvents),
    [filteredEvents]
  );

  const fullFlowLedgers = useMemo(
    () => buildProductFlowLedgers(filteredEvents),
    [filteredEvents]
  );

  const dailySnapshots = useMemo(
    () => buildDailyStockFlowSnapshots(filteredEvents),
    [filteredEvents]
  );

  const masterLedgerAsc = useMemo(() => {
    return [...filteredEvents].sort(
      (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime()
    );
  }, [filteredEvents]);

  const packingVariants = (productId: string) =>
    variantMap.get(productId) ?? null;

  const FlowQtyCell = ({
    productId,
    qty,
    unit,
  }: {
    productId: string;
    qty: number;
    unit?: string | null;
  }) =>
    qty > 0 ? (
      <IngredientQtyDisplay
        qty={qty}
        unit={unit}
        variants={packingVariants(productId)}
      />
    ) : (
      <>—</>
    );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="p-4 border-b border-slate-100 space-y-3 bg-gradient-to-r from-slate-50 to-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-indigo-600" />
            Ingredient stock flow — godown · kitchen · recipe use (orders)
          </h2>
          <div className="flex gap-2">
            {view === "fullflow" ? (
              <Button
                variant="outline"
                size="sm"
                className="rounded-lg text-[10px] font-bold"
                onClick={() => {
                  setExpandAllProducts((v) => !v);
                  setExpandedProductId(null);
                }}
              >
                {expandAllProducts ? "Collapse all" : "Expand all products"}
              </Button>
            ) : null}
            <Button variant="outline" size="sm" onClick={load} className="rounded-lg">
              <RefreshCw className="h-3.5 w-3.5 mr-1" />
              Refresh
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["today", "Today"],
              ["yesterday", "Yesterday"],
              ["week", "Last 7 days"],
              ["month", "Last 30 days"],
              ["custom", "Custom range"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPreset(id)}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-bold border ${
                preset === id
                  ? "bg-indigo-600 text-white border-indigo-700"
                  : "bg-white text-slate-600 border-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {preset === "custom" ? (
          <div className="flex flex-wrap gap-2 items-end">
            <div>
              <label className="text-[9px] font-bold uppercase text-slate-500">
                From
              </label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-9 text-xs w-40"
              />
            </div>
            <div>
              <label className="text-[9px] font-bold uppercase text-slate-500">
                To
              </label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-9 text-xs w-40"
              />
            </div>
            <Calendar className="h-4 w-4 text-slate-400 mb-2" />
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2 items-center">
          <Input
            value={itemFilter}
            onChange={(e) => setItemFilter(e.target.value)}
            placeholder="Filter by ingredient name / code…"
            className="h-9 max-w-xs text-xs"
          />
          <div className="flex gap-1 ml-auto flex-wrap">
            {(
              [
                ["daily_detail", "Rozana · har item"],
                ["journey", "A → B (kahin se → tak)"],
                ["master", "Master ledger (all)"],
                ["fullflow", "Per ingredient story"],
                ["timeline", "Latest first"],
                ["item", "Totals per item"],
                ["daily", "Daily (shop total)"],
                ["monthly", "Monthly"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold border ${
                  view === id
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white border-slate-200 text-slate-600"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-[10px] text-slate-500 font-medium">
          <strong>Rozana · har item</strong>: us din warehouse me kab stock aaya (purchase),
          kab kitchen me gaya (transfer), kitchen me kab kitna use hua aur{" "}
          <strong>kis order / dish</strong> ke liye (settled bill + recipe). Purchases:{" "}
          <Link href="/dashboard/purchase" className="text-indigo-700 font-bold underline">
            Ingredient Purchases
          </Link>
          .
        </p>
        <StockFlowLifecycleLegend />
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
        </div>
      ) : view === "master" ? (
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full text-[11px]">
            <thead className="bg-slate-900 text-white sticky top-0 font-bold">
              <tr>
                <th className="text-left p-2 w-36">Date / time</th>
                <th className="text-left p-2">Ingredient</th>
                <th className="text-left p-2">Action</th>
                <th className="text-left p-2 min-w-[200px]">A → B (kahin se → tak)</th>
                <th className="text-right p-2">Qty</th>
                <th className="text-left p-2">Ref</th>
                <th className="text-left p-2">Detail</th>
              </tr>
            </thead>
            <tbody>
              {masterLedgerAsc.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-slate-400">
                    Is range mein koi movement / consumption nahi.
                  </td>
                </tr>
              ) : (
                masterLedgerAsc.map((e) => (
                  <tr key={e.id} className="border-t border-slate-100 hover:bg-indigo-50/40">
                    <td className="p-2 font-mono text-[10px] text-slate-500 whitespace-nowrap">
                      {new Date(e.at).toLocaleString()}
                    </td>
                    <td className="p-2 font-semibold text-slate-900">
                      {e.productName}
                      {e.productCode ? (
                        <span className="block text-[9px] font-mono text-slate-400">
                          {e.productCode}
                        </span>
                      ) : null}
                    </td>
                    <td className="p-2 font-medium text-slate-700">
                      {STOCK_FLOW_TYPE_LABEL[e.type]}
                    </td>
                    <td className="p-2">
                      <StockFlowJourneyAB
                        from={e.locationFrom}
                        to={e.locationTo}
                        qty={e.qty}
                        unit={e.unit}
                        variants={packingVariants(e.productId)}
                        sentenceUr={
                          describeStockFlowJourney(e, {
                            variants: packingVariants(e.productId),
                          }).sentenceUr
                        }
                        layout="stack"
                      />
                    </td>
                    <td className="p-2 text-right font-mono font-bold">
                      <IngredientQtyDisplay
                        qty={e.qty}
                        unit={e.unit}
                        variants={packingVariants(e.productId)}
                      />
                    </td>
                    <td className="p-2 font-mono text-[10px] text-slate-500">{e.ref}</td>
                    <td className="p-2 text-slate-600 max-w-xs">{e.detail}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : view === "journey" ? (
        <div className="max-h-[72vh] overflow-auto">
          <table className="w-full text-[11px]">
            <thead className="bg-indigo-950 text-white sticky top-0 font-bold">
              <tr>
                <th className="text-left p-2 w-36">Date / time</th>
                <th className="text-left p-2">Ingredient</th>
                <th className="text-left p-2 min-w-[280px]">A se B (poora rasta)</th>
                <th className="text-left p-2">Type</th>
                <th className="text-left p-2">Ref / detail</th>
              </tr>
            </thead>
            <tbody>
              {masterLedgerAsc.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-12 text-center text-slate-400">
                    Koi movement nahi — pehle purchase, transfer, ya sale settle karein.
                  </td>
                </tr>
              ) : (
                masterLedgerAsc.map((e) => {
                  const j = describeStockFlowJourney(e, {
                    variants: packingVariants(e.productId),
                  });
                  return (
                    <tr
                      key={e.id}
                      className="border-t border-slate-100 hover:bg-indigo-50/30"
                    >
                      <td className="p-2 font-mono text-[10px] text-slate-500 whitespace-nowrap">
                        {new Date(e.at).toLocaleString()}
                      </td>
                      <td className="p-2 font-semibold text-slate-900">
                        {e.productName}
                      </td>
                      <td className="p-2">
                        <StockFlowJourneyAB
                          from={j.from}
                          to={j.to}
                          qty={e.qty}
                          unit={e.unit}
                          variants={packingVariants(e.productId)}
                          sentenceUr={j.sentenceUr}
                          layout="stack"
                        />
                      </td>
                      <td className="p-2 text-slate-700 font-medium">
                        {STOCK_FLOW_TYPE_LABEL[e.type]}
                      </td>
                      <td className="p-2 text-slate-600">
                        <span className="font-mono text-[10px] block text-slate-500">
                          {e.ref}
                        </span>
                        <span className="text-[10px]">{e.detail}</span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : view === "fullflow" ? (
        <div className="max-h-[70vh] overflow-auto p-4 space-y-3 bg-slate-50/50">
          {fullFlowLedgers.length === 0 ? (
            <p className="text-center text-slate-400 text-sm py-12">
              Is date range mein koi movement nahi — purchase ya transfer karein.
            </p>
          ) : (
            fullFlowLedgers.map((ledger) => {
              const open =
                expandAllProducts ||
                expandedProductId === ledger.productId ||
                fullFlowLedgers.length === 1;
              return (
                <div
                  key={ledger.productId}
                  className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedProductId(
                        open ? null : ledger.productId
                      )
                    }
                    className="w-full text-left p-4 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/80 transition-colors"
                  >
                    <div>
                      <div className="font-black text-slate-900 text-sm">
                        {ledger.productName}
                        {ledger.productCode ? (
                          <span className="ml-2 text-[10px] font-mono text-slate-400">
                            {ledger.productCode}
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[10px] text-slate-500 font-semibold mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>{ledger.lines.length} step(s)</span>
                        <span className="inline-flex items-center gap-1">
                          period net:
                          <IngredientQtyDisplay
                            qty={ledger.totals.netIn}
                            unit={ledger.unit}
                            variants={packingVariants(ledger.productId)}
                            align="left"
                            className="inline-flex text-indigo-800"
                            secondaryClassName="text-[9px] font-semibold text-indigo-600/80"
                          />
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[9px] font-bold">
                      <span className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-100">
                        +
                        {ingredientStockSingleLine(
                          ledger.totals.purchaseIn,
                          ledger.unit,
                          packingVariants(ledger.productId)
                        )}{" "}
                        buy
                      </span>
                      <span className="px-2 py-1 rounded-lg bg-orange-50 text-orange-800 border border-orange-100">
                        {ingredientStockSingleLine(
                          ledger.totals.importKitchen,
                          ledger.unit,
                          packingVariants(ledger.productId)
                        )}{" "}
                        to kitchen
                      </span>
                      <span className="px-2 py-1 rounded-lg bg-violet-50 text-violet-900 border border-violet-100">
                        {ingredientStockSingleLine(
                          ledger.totals.kitchenConsumed,
                          ledger.unit,
                          packingVariants(ledger.productId)
                        )}{" "}
                        used (sale)
                      </span>
                      <span className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-100">
                        {ingredientStockSingleLine(
                          ledger.totals.returnGodown,
                          ledger.unit,
                          packingVariants(ledger.productId)
                        )}{" "}
                        return
                      </span>
                      {ledger.totals.wastage > 0 ? (
                        <span className="px-2 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-100">
                          {ingredientStockSingleLine(
                            ledger.totals.wastage,
                            ledger.unit,
                            packingVariants(ledger.productId)
                          )}{" "}
                          waste
                        </span>
                      ) : null}
                    </div>
                  </button>
                  {open ? (
                    <div className="border-t border-slate-100">
                      <table className="w-full text-[11px]">
                        <thead className="bg-slate-50 text-slate-600 font-bold">
                          <tr>
                            <th className="text-left p-2 w-36">Date / time</th>
                            <th className="text-left p-2">Kya hua</th>
                            <th className="text-left p-2 min-w-[220px]">A → B</th>
                            <th className="text-right p-2">Qty</th>
                            <th className="text-right p-2">+/−</th>
                            <th className="text-right p-2">Running</th>
                            <th className="text-left p-2">Detail</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ledger.lines.map((line) => (
                              <tr
                                key={line.id}
                                className="border-t border-slate-50 hover:bg-indigo-50/30"
                              >
                                <td className="p-2 font-mono text-[10px] text-slate-500 whitespace-nowrap">
                                  {new Date(line.at).toLocaleString()}
                                </td>
                                <td className="p-2 font-semibold text-slate-800">
                                  {STOCK_FLOW_TYPE_LABEL[line.type]}
                                </td>
                                <td className="p-2">
                                  <StockFlowJourneyAB
                                    from={line.locationFrom}
                                    to={line.locationTo}
                                    qty={line.qty}
                                    unit={line.unit}
                                    variants={packingVariants(ledger.productId)}
                                  />
                                </td>
                                <td className="p-2 text-right font-mono font-bold">
                                  <IngredientQtyDisplay
                                    qty={line.qty}
                                    unit={line.unit}
                                    variants={packingVariants(ledger.productId)}
                                  />
                                </td>
                                <td
                                  className={`p-2 text-right font-mono font-bold ${
                                    line.delta >= 0
                                      ? "text-emerald-700"
                                      : "text-rose-700"
                                  }`}
                                >
                                  {line.delta >= 0 ? "+" : "−"}
                                  {ingredientStockSingleLine(
                                    Math.abs(line.delta),
                                    line.unit,
                                    packingVariants(ledger.productId)
                                  )}
                                </td>
                                <td className="p-2 text-right font-mono text-indigo-900 font-bold">
                                  <IngredientQtyDisplay
                                    qty={line.balanceAfter}
                                    unit={line.unit}
                                    variants={packingVariants(ledger.productId)}
                                  />
                                </td>
                                <td className="p-2 text-slate-500 max-w-[200px] truncate">
                                  {line.detail}
                                </td>
                              </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      ) : view === "daily_detail" ? (
        <div className="max-h-[72vh] overflow-auto p-3 space-y-2 bg-slate-50/60">
          {dailySnapshots.length === 0 ? (
            <p className="text-center text-slate-400 text-sm py-12">
              Is range mein koi movement / consumption nahi.
            </p>
          ) : (
            dailySnapshots.map((day) => {
              const open = expandedDayKey === day.dayKey;
              const hasRows = day.ingredients.some(
                (i) =>
                  i.purchaseGodown > 0 ||
                  i.purchaseKitchenDirect > 0 ||
                  i.importKitchen > 0 ||
                  i.returnGodown > 0 ||
                  i.kitchenConsumed > 0 ||
                  i.wastage > 0
              );
              if (!hasRows) return null;
              return (
                <div
                  key={day.dayKey}
                  className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedDayKey(open ? null : day.dayKey)
                    }
                    className="w-full text-left px-4 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50"
                  >
                    <div className="font-black text-slate-900 text-sm">
                      {day.dayLabel}
                      <span className="ml-2 text-[10px] font-semibold text-slate-500">
                        {day.warehouseInLines.length} purchase ·{" "}
                        {day.transferLines.length} transfer ·{" "}
                        {day.consumptionLines.length} kitchen use
                      </span>
                    </div>
                    <span className="text-[10px] text-indigo-600 font-bold">
                      {open ? "Band karein ▲" : "Kholo ▼"}
                    </span>
                  </button>
                  {open ? (
                    <div className="border-t border-slate-100 p-3 space-y-4">
                      {day.warehouseInLines.length > 0 ? (
                        <div>
                          <p className="text-[9px] font-black uppercase text-emerald-800 mb-1">
                            Warehouse / kitchen par stock aaya (purchase receive)
                          </p>
                          <table className="w-full text-[10px]">
                            <thead className="text-slate-500 font-bold">
                              <tr>
                                <th className="text-left p-1">Time</th>
                                <th className="text-left p-1">Item</th>
                                <th className="text-left p-1 col-span-2">A → B (kahin se → tak)</th>
                                <th className="text-left p-1">PO ref</th>
                              </tr>
                            </thead>
                            <tbody>
                              {day.warehouseInLines.map((e) => (
                                <tr
                                  key={e.id}
                                  className="border-t border-slate-50"
                                >
                                  <td className="p-1 font-mono text-slate-500 whitespace-nowrap">
                                    {new Date(e.at).toLocaleTimeString()}
                                  </td>
                                  <td className="p-1 font-semibold">{e.productName}</td>
                                  <td className="p-1" colSpan={2}>
                                    <StockFlowJourneyAB
                                      from={e.locationFrom}
                                      to={e.locationTo}
                                      qty={e.qty}
                                      unit={e.unit}
                                      variants={packingVariants(e.productId)}
                                    />
                                  </td>
                                  <td className="p-1 font-mono">{e.ref}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : null}

                      {day.transferLines.length > 0 ? (
                        <div>
                          <p className="text-[9px] font-black uppercase text-amber-800 mb-1">
                            Godown ↔ kitchen transfer
                          </p>
                          <table className="w-full text-[10px]">
                            <thead className="text-slate-500 font-bold">
                              <tr>
                                <th className="text-left p-1">Time</th>
                                <th className="text-left p-1">Item</th>
                                <th className="text-left p-1 col-span-2">A → B</th>
                              </tr>
                            </thead>
                            <tbody>
                              {day.transferLines.map((e) => (
                                <tr
                                  key={e.id}
                                  className="border-t border-slate-50"
                                >
                                  <td className="p-1 font-mono text-slate-500 whitespace-nowrap">
                                    {new Date(e.at).toLocaleTimeString()}
                                  </td>
                                  <td className="p-1 font-semibold">{e.productName}</td>
                                  <td className="p-1" colSpan={2}>
                                    <StockFlowJourneyAB
                                      from={e.locationFrom}
                                      to={e.locationTo}
                                      qty={e.qty}
                                      unit={e.unit}
                                      variants={packingVariants(e.productId)}
                                    />
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : null}

                      <div>
                        <p className="text-[9px] font-black uppercase text-violet-800 mb-1">
                          Rozana har ingredient (summary)
                        </p>
                        <table className="w-full text-[10px]">
                          <thead className="bg-slate-50 text-slate-600 font-bold">
                            <tr>
                              <th className="text-left p-1.5">Ingredient</th>
                              <th className="text-right p-1.5">Buy → godown</th>
                              <th className="text-right p-1.5">Buy → kitchen</th>
                              <th className="text-right p-1.5">To kitchen</th>
                              <th className="text-right p-1.5">Kitchen use</th>
                              <th className="text-right p-1.5">Return godown</th>
                              <th className="text-right p-1.5">Waste</th>
                            </tr>
                          </thead>
                          <tbody>
                            {day.ingredients.map((ing) => (
                              <tr
                                key={ing.productId}
                                className="border-t border-slate-100"
                              >
                                <td className="p-1.5 font-semibold">
                                  {ing.productName}
                                </td>
                                <td className="p-1.5 text-right font-mono text-emerald-800">
                                  <FlowQtyCell
                                    productId={ing.productId}
                                    qty={ing.purchaseGodown}
                                    unit={ing.unit}
                                  />
                                </td>
                                <td className="p-1.5 text-right font-mono text-teal-800">
                                  <FlowQtyCell
                                    productId={ing.productId}
                                    qty={ing.purchaseKitchenDirect}
                                    unit={ing.unit}
                                  />
                                </td>
                                <td className="p-1.5 text-right font-mono text-orange-800">
                                  <FlowQtyCell
                                    productId={ing.productId}
                                    qty={ing.importKitchen}
                                    unit={ing.unit}
                                  />
                                </td>
                                <td className="p-1.5 text-right font-mono text-violet-900 font-bold">
                                  <FlowQtyCell
                                    productId={ing.productId}
                                    qty={ing.kitchenConsumed}
                                    unit={ing.unit}
                                  />
                                </td>
                                <td className="p-1.5 text-right font-mono text-amber-800">
                                  <FlowQtyCell
                                    productId={ing.productId}
                                    qty={ing.returnGodown}
                                    unit={ing.unit}
                                  />
                                </td>
                                <td className="p-1.5 text-right font-mono text-rose-700">
                                  <FlowQtyCell
                                    productId={ing.productId}
                                    qty={ing.wastage}
                                    unit={ing.unit}
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {day.consumptionLines.length > 0 ? (
                        <div>
                          <p className="text-[9px] font-black uppercase text-violet-900 mb-1">
                            Kitchen use detail — kis order / dish ke liye
                          </p>
                          <table className="w-full text-[10px]">
                            <thead className="text-slate-500 font-bold">
                              <tr>
                                <th className="text-left p-1">Time</th>
                                <th className="text-left p-1">Ingredient</th>
                                <th className="text-left p-1 min-w-[180px]">A → B (use)</th>
                                <th className="text-left p-1">Order</th>
                                <th className="text-left p-1">Dishes</th>
                              </tr>
                            </thead>
                            <tbody>
                              {day.consumptionLines.map((e) => (
                                <tr
                                  key={e.id}
                                  className="border-t border-slate-50 hover:bg-violet-50/40"
                                >
                                  <td className="p-1 font-mono text-slate-500 whitespace-nowrap">
                                    {new Date(e.at).toLocaleTimeString()}
                                  </td>
                                  <td className="p-1 font-semibold">{e.productName}</td>
                                  <td className="p-1">
                                    <StockFlowJourneyAB
                                      from={e.locationFrom}
                                      to={e.locationTo}
                                      qty={e.qty}
                                      unit={e.unit}
                                      variants={packingVariants(e.productId)}
                                      sentenceUr={
                                        describeStockFlowJourney(e, {
                                          variants: packingVariants(e.productId),
                                        }).sentenceUr
                                      }
                                      layout="stack"
                                    />
                                  </td>
                                  <td className="p-1 font-mono">{e.ref}</td>
                                  <td className="p-1 text-slate-600 max-w-[240px]">
                                    {e.detail.replace(/^Recipe use \(sale\): /, "")}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      ) : view === "timeline" ? (
        <div className="max-h-[480px] overflow-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 sticky top-0 font-bold text-slate-600">
              <tr>
                <th className="text-left p-2">Date</th>
                <th className="text-left p-2">Ingredient</th>
                <th className="text-left p-2">Movement</th>
                <th className="text-right p-2">Qty</th>
                <th className="text-left p-2">Detail</th>
              </tr>
            </thead>
            <tbody>
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400">
                    No movements in this range.
                  </td>
                </tr>
              ) : (
                filteredEvents.map((e) => (
                  <tr key={e.id} className="border-t border-slate-100">
                    <td className="p-2 font-mono text-[10px] text-slate-500 whitespace-nowrap">
                      {new Date(e.at).toLocaleString()}
                    </td>
                    <td className="p-2 font-semibold">{e.productName}</td>
                    <td className="p-2">
                      {STOCK_FLOW_TYPE_LABEL[e.type]}
                      <div className="mt-1">
                        <StockFlowJourneyAB
                          from={e.locationFrom}
                          to={e.locationTo}
                          qty={e.qty}
                          unit={e.unit}
                          variants={packingVariants(e.productId)}
                        />
                      </div>
                    </td>
                    <td className="p-2 text-right font-mono font-bold">
                      <IngredientQtyDisplay
                        qty={e.qty}
                        unit={e.unit}
                        variants={packingVariants(e.productId)}
                      />
                    </td>
                    <td className="p-2 text-slate-600 max-w-md truncate">
                      {e.detail}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : view === "item" ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 font-bold text-slate-600">
              <tr>
                <th className="text-left p-2">Item</th>
                <th className="text-right p-2">Purchased in</th>
                <th className="text-right p-2">To kitchen</th>
                <th className="text-right p-2">Used (recipes)</th>
                <th className="text-right p-2">Back to godown</th>
                <th className="text-right p-2">Wastage</th>
                <th className="text-right p-2">Period net*</th>
              </tr>
            </thead>
            <tbody>
              {byItem.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    No data for selected dates.
                  </td>
                </tr>
              ) : (
                byItem.map((row) => (
                  <tr key={row.productId} className="border-t border-slate-100">
                    <td className="p-2 font-semibold">{row.productName}</td>
                    <td className="p-2 text-right font-mono text-emerald-800">
                      <FlowQtyCell
                        productId={row.productId}
                        qty={row.purchaseIn}
                        unit={row.unit}
                      />
                    </td>
                    <td className="p-2 text-right font-mono text-orange-800">
                      <FlowQtyCell
                        productId={row.productId}
                        qty={row.importKitchen}
                        unit={row.unit}
                      />
                    </td>
                    <td className="p-2 text-right font-mono text-violet-800">
                      <FlowQtyCell
                        productId={row.productId}
                        qty={row.kitchenConsumed}
                        unit={row.unit}
                      />
                    </td>
                    <td className="p-2 text-right font-mono text-amber-800">
                      <FlowQtyCell
                        productId={row.productId}
                        qty={row.returnGodown}
                        unit={row.unit}
                      />
                    </td>
                    <td className="p-2 text-right font-mono text-rose-800">
                      <FlowQtyCell
                        productId={row.productId}
                        qty={row.wastage}
                        unit={row.unit}
                      />
                    </td>
                    <td className="p-2 text-right font-mono font-bold">
                      <IngredientQtyDisplay
                        qty={row.netIn}
                        unit={row.unit}
                        variants={packingVariants(row.productId)}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <p className="text-[9px] text-slate-400 p-3">
            *Period net = purchase + returns − to kitchen − recipe use − wastage − adjustments
            (not live godown/kitchen on-hand).
          </p>
        </div>
      ) : view === "daily" ? (
        <div className="overflow-x-auto">
          <p className="text-[9px] text-amber-800 bg-amber-50 border-b border-amber-100 p-2 font-medium">
            Neeche qty sab ingredients ka jama hai (alag units mix — book totals only). Har item
            ke packing + base unit ke liye &quot;Rozana · har item&quot; ya &quot;By item&quot; tab
            use karein.
          </p>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 font-bold text-slate-600">
              <tr>
                <th className="text-left p-2">Day</th>
                <th className="text-right p-2">Purchase in</th>
                <th className="text-right p-2">To kitchen</th>
                <th className="text-right p-2">Recipe use</th>
                <th className="text-right p-2">To godown</th>
                <th className="text-right p-2">Wastage</th>
                <th className="text-right p-2">Events</th>
              </tr>
            </thead>
            <tbody>
              {byDay.map((d) => (
                <tr key={d.key} className="border-t border-slate-100">
                  <td className="p-2 font-mono font-semibold">{d.label}</td>
                  <td className="p-2 text-right font-mono">
                    {formatQty(d.purchaseIn)}
                  </td>
                  <td className="p-2 text-right font-mono">
                    {formatQty(d.importKitchen)}
                  </td>
                  <td className="p-2 text-right font-mono text-violet-800">
                    {formatQty(d.kitchenConsumed)}
                  </td>
                  <td className="p-2 text-right font-mono">
                    {formatQty(d.returnGodown)}
                  </td>
                  <td className="p-2 text-right font-mono text-rose-700">
                    {formatQty(d.wastage)}
                  </td>
                  <td className="p-2 text-right">{d.events}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 font-bold text-slate-600">
              <tr>
                <th className="text-left p-2">Month</th>
                <th className="text-right p-2">Purchase in</th>
                <th className="text-right p-2">To kitchen</th>
                <th className="text-right p-2">Recipe use</th>
                <th className="text-right p-2">To godown</th>
                <th className="text-right p-2">Wastage</th>
                <th className="text-right p-2">Events</th>
              </tr>
            </thead>
            <tbody>
              {byMonth.map((m) => (
                <tr key={m.key} className="border-t border-slate-100">
                  <td className="p-2 font-mono font-semibold">{m.label}</td>
                  <td className="p-2 text-right font-mono">
                    {formatQty(m.purchaseIn)}
                  </td>
                  <td className="p-2 text-right font-mono">
                    {formatQty(m.importKitchen)}
                  </td>
                  <td className="p-2 text-right font-mono text-violet-800">
                    {formatQty(m.kitchenConsumed)}
                  </td>
                  <td className="p-2 text-right font-mono">
                    {formatQty(m.returnGodown)}
                  </td>
                  <td className="p-2 text-right font-mono text-rose-700">
                    {formatQty(m.wastage)}
                  </td>
                  <td className="p-2 text-right">{m.events}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}