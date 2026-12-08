"use client";

import type { PurchaseConversionSummary } from "@/lib/inventory/purchase-unit-conversion";

export function PurchaseUnitConversionHint({
  summary,
  compact,
}: {
  summary: PurchaseConversionSummary | null;
  compact?: boolean;
}) {
  if (!summary || !summary.lines.length) return null;

  if (compact) {
    return (
      <p className="text-[9px] text-emerald-800 font-semibold mt-0.5 leading-tight">
        Book: +{summary.baseStockDelta} {summary.bookUnitLabel} · Rs {summary.costPerBookUnit.toFixed(2)}/
        {summary.bookUnitLabel}
      </p>
    );
  }

  return (
    <div className="mt-1 rounded-md border border-emerald-100 bg-emerald-50/80 px-1.5 py-1 space-y-0.5">
      {summary.lines.map((line, i) => (
        <p key={i} className="text-[9px] text-emerald-900 leading-snug font-medium">
          {line}
        </p>
      ))}
    </div>
  );
}