"use client";

import Link from "next/link";
import { CheckCircle2, Circle, Warehouse } from "lucide-react";
import {
  INGREDIENT_WAREHOUSE_STEPS,
  KITCHEN_STORE_NAME,
  RESTAURANT_INGREDIENT_GODOWN_ENABLED,
} from "@/lib/warehouse/ingredient-warehouse";

type Props = {
  activeStep?: 1 | 2 | 3 | 4;
  godownName?: string;
  /** Hide the 4-step grid (purchase panel — keeps views clean). */
  compact?: boolean;
};

export function IngredientWarehouseWorkflowBanner({
  activeStep = 1,
  godownName,
  compact = false,
}: Props) {
  if (compact) {
    if (!RESTAURANT_INGREDIENT_GODOWN_ENABLED) {
      return (
        <span className="mb-2 block text-[11px] font-semibold text-orange-900">
          Purchases add stock to <strong>{KITCHEN_STORE_NAME}</strong> (prep floor).
        </span>
      );
    }
    return (
      <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
        <span className="font-semibold text-amber-900">
          Warehouse: receive → godown or kitchen → issue to kitchen before service.
        </span>
        <Link
          href="/dashboard/restaurant/warehouse"
          className="font-bold text-amber-800 underline underline-offset-2"
        >
          Open warehouse desk
        </Link>
      </div>
    );
  }
  return (
    <div className="mb-4 rounded-2xl border border-amber-200/80 bg-gradient-to-r from-amber-50 via-orange-50/80 to-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1">
          <Warehouse className="h-3.5 w-3.5" />
          Ingredient warehouse flow
        </span>
        {godownName ? (
          <span className="text-[11px] font-semibold text-amber-900">
            Receiving into: <strong>{godownName}</strong>
          </span>
        ) : null}
        <Link
          href="/dashboard/restaurant/warehouse"
          className="text-[11px] font-bold text-amber-800 underline underline-offset-2 ml-auto"
        >
          Open warehouse desk →
        </Link>
      </div>
      <ol className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {INGREDIENT_WAREHOUSE_STEPS.filter((s) => {
          if (RESTAURANT_INGREDIENT_GODOWN_ENABLED) return true;
          return (
            s.step !== 2 &&
            s.step !== 3 &&
            s.title !== "Receive location" &&
            s.title !== "Import to kitchen"
          );
        }).map((s) => {
          const done = s.step < activeStep;
          const current = s.step === activeStep;
          return (
            <li
              key={s.step}
              className={`rounded-xl border p-3 text-xs ${
                current
                  ? "border-amber-400 bg-white shadow-sm ring-1 ring-amber-200"
                  : done
                    ? "border-emerald-200 bg-emerald-50/50"
                    : "border-slate-200 bg-white/60"
              }`}
            >
              <div className="flex items-center gap-2 font-black text-slate-900 mb-1">
                {done ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                ) : (
                  <Circle
                    className={`h-4 w-4 shrink-0 ${
                      current ? "text-amber-600" : "text-slate-300"
                    }`}
                  />
                )}
                Step {s.step}: {s.title}
              </div>
              <p className="text-slate-600 font-medium leading-snug">{s.detail}</p>
            </li>
          );
        })}
      </ol>
      {RESTAURANT_INGREDIENT_GODOWN_ENABLED ? (
        <p className="text-[10px] text-slate-500 mt-2 font-medium">
          Default receive is <strong>godown</strong>; choose <strong>kitchen (direct)</strong> on purchase for outside
          deliveries. You can still import godown → kitchen or return kitchen → godown from the warehouse desk.
        </p>
      ) : (
        <p className="text-[10px] text-slate-500 mt-2 font-medium">
          Purchases go straight to <strong>{KITCHEN_STORE_NAME}</strong> — no separate godown step.
        </p>
      )}
    </div>
  );
}