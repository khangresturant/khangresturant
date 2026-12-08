"use client";

import React from "react";
import { ArrowRight } from "lucide-react";
import {
  ingredientStockSingleLine,
  type IngredientPackingVariant,
} from "@/lib/inventory/ingredient-stock-display";
import { RESTAURANT_INGREDIENT_GODOWN_ENABLED } from "@/lib/warehouse/ingredient-warehouse";

/** Visual A → qty → B chip for stock flow rows. */
export function StockFlowJourneyAB({
  from,
  to,
  qty,
  unit,
  variants,
  sentenceUr,
  layout = "inline",
}: {
  from: string;
  to: string;
  qty?: number;
  unit?: string | null;
  variants?: IngredientPackingVariant[] | null;
  sentenceUr?: string;
  layout?: "inline" | "stack";
}) {
  const qtyText =
    qty != null && qty > 0
      ? ingredientStockSingleLine(qty, unit, variants)
      : "";
  const path = (
    <div
      className={`flex items-center gap-1 ${
        layout === "stack" ? "flex-col items-stretch" : "flex-wrap"
      }`}
    >
      <span className="px-2 py-1 rounded-lg bg-amber-50 text-amber-950 font-bold border border-amber-200 text-[10px] leading-tight">
        {from}
      </span>
      {layout === "inline" ? (
        <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
      ) : (
        <div className="flex items-center justify-center gap-1 py-0.5">
          <span className="h-px flex-1 bg-slate-200" />
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
          <span className="h-px flex-1 bg-slate-200" />
        </div>
      )}
      {qtyText ? (
        <>
          <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white font-mono font-bold text-[10px] shrink-0 max-w-[200px] text-center leading-tight">
            {qtyText}
          </span>
          {layout === "inline" ? (
            <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          ) : null}
        </>
      ) : null}
      <span className="px-2 py-1 rounded-lg bg-orange-50 text-orange-950 font-bold border border-orange-200 text-[10px] leading-tight">
        {to}
      </span>
    </div>
  );

  if (!sentenceUr) return path;

  return (
    <div className="space-y-1">
      {path}
      <p className="text-[9px] text-slate-600 font-medium leading-snug">{sentenceUr}</p>
    </div>
  );
}

/** Lifecycle legend: Supplier → Godown → Kitchen → Use */
export function StockFlowLifecycleLegend() {
  const steps = [
    "Supplier",
    "Godown",
    "Kitchen",
    "Recipe / sale",
  ];
  return (
    <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold text-slate-600">
      <span className="text-slate-400 uppercase tracking-wide mr-1">A → B chain:</span>
      {steps.map((s, i) => (
        <React.Fragment key={s}>
          <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200">
            {s}
          </span>
          {i < steps.length - 1 ? (
            <ArrowRight className="h-3 w-3 text-slate-400" />
          ) : null}
        </React.Fragment>
      ))}
    </div>
  );
}