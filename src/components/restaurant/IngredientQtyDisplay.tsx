"use client";

import React from "react";
import {
  ingredientStockDisplayLines,
  type IngredientPackingVariant,
} from "@/lib/inventory/ingredient-stock-display";

type Props = {
  qty: number;
  unit?: string | null;
  variants?: IngredientPackingVariant[] | null;
  /** Godown/kitchen: main unit on top, one book-total line below. */
  warehouse?: boolean;
  className?: string;
  primaryClassName?: string;
  secondaryClassName?: string;
  align?: "left" | "right" | "center";
};

export function IngredientQtyDisplay({
  qty,
  unit,
  variants,
  warehouse = false,
  className = "",
  primaryClassName = "",
  secondaryClassName = "text-[10px] font-semibold text-slate-500 mt-0.5 tabular-nums",
  align = "right",
}: Props) {
  const lines = ingredientStockDisplayLines(qty, unit, variants, {
    warehouse,
  });
  const alignClass =
    align === "left" ? "text-left" : align === "center" ? "text-center" : "text-right";

  return (
    <div className={`leading-tight ${alignClass} ${className}`}>
      <div className={primaryClassName}>{lines.primary}</div>
      {lines.secondary && lines.secondary !== lines.primary ? (
        <div className={secondaryClassName}>
          {warehouse ? (
            <span className="block text-[9px] font-bold uppercase tracking-wide opacity-80">
              Book total
            </span>
          ) : null}
          <span>{lines.secondary}</span>
        </div>
      ) : null}
    </div>
  );
}