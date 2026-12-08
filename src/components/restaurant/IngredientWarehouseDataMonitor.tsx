"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import type {
  MonitorStatus,
  WarehouseMonitorReport,
} from "@/lib/warehouse/warehouse-data-monitor";

function StatusIcon({ status }: { status: MonitorStatus }) {
  if (status === "ok") {
    return <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />;
  }
  if (status === "error") {
    return <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />;
  }
  return <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />;
}

type Props = {
  report: WarehouseMonitorReport | null;
  loading: boolean;
  onRecheck: () => void;
};

export function IngredientWarehouseDataMonitor({
  report,
  loading,
  onRecheck,
}: Props) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-slate-50 to-white">
        <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
          <Database className="h-4 w-4 text-indigo-600" />
          Database monitor (live cross-check)
        </h2>
        <button
          type="button"
          onClick={onRecheck}
          disabled={loading}
          className="text-[10px] font-bold text-indigo-700 underline disabled:opacity-50"
        >
          {loading ? "Checking…" : "Re-run checks"}
        </button>
      </div>

      {loading && !report ? (
        <div className="p-10 flex justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-500" />
        </div>
      ) : report ? (
        <div className="p-4 space-y-4">
          <p className="text-[10px] text-slate-500 font-medium flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
            Last verified:{" "}
            <span className="font-mono text-slate-700">
              {new Date(report.checkedAt).toLocaleString()}
            </span>
            — counts read directly from Supabase tables, then compared to flow report.
          </p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[10px]">
            {[
              ["Ingredients", report.snapshot.ingredientProducts],
              ["Stock bin rows", report.snapshot.stockRows],
              ["Book units", report.snapshot.bookUnitsTotal.toFixed(2)],
              ["Located units", report.snapshot.locatedUnitsTotal.toFixed(2)],
              ["POs (30d)", report.snapshot.purchaseOrders30d],
              ["Transfers (30d)", report.snapshot.transferLogs30d],
              ["Wastage (30d)", report.snapshot.wastageRows30d],
              ["Flow lines (30d)", report.snapshot.flowEvents30d],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="rounded-lg border border-slate-100 bg-slate-50/80 px-2.5 py-2"
              >
                <div className="font-bold uppercase text-slate-500">{label}</div>
                <div className="font-mono font-black text-slate-900 text-sm mt-0.5">
                  {val}
                </div>
              </div>
            ))}
          </div>

          <ul className="space-y-2">
            {report.checks.map((c) => (
              <li
                key={c.id}
                className={`flex gap-2 items-start rounded-xl border px-3 py-2.5 text-[11px] ${
                  c.status === "ok"
                    ? "border-emerald-100 bg-emerald-50/40"
                    : c.status === "error"
                      ? "border-rose-100 bg-rose-50/40"
                      : "border-amber-100 bg-amber-50/40"
                }`}
              >
                <StatusIcon status={c.status} />
                <div>
                  <div className="font-bold text-slate-900">{c.label}</div>
                  <div className="text-slate-600 mt-0.5 leading-snug">{c.detail}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="p-6 text-center text-slate-400 text-xs">No monitor data yet.</p>
      )}
    </section>
  );
}