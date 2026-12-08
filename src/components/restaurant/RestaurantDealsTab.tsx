"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, Plus, Tag } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useShop } from "@/context/ShopContext";
import { type RestaurantDeal, dealSavingsPercent } from "@/lib/restaurant-deals";
import {
  dealIsPosReady,
  normalizeDealItem,
  parseAllowedProductIds,
  slotLabelDisplay,
} from "@/lib/restaurant-deal-slots";
import { cn } from "@/lib/utils";
import { fetchRestaurantDealsForPos } from "@/lib/restaurant-deals-fetch";
import { toast } from "sonner";

type Props = {
  onConfigureDeal: (deal: RestaurantDeal) => void;
  /** Shared POS search bar filters deal names when Deals tab is active. */
  searchQuery?: string;
  gridFocused?: boolean;
  onGridFocusChange?: (focused: boolean) => void;
};

export function RestaurantDealsTab({
  onConfigureDeal,
  searchQuery = "",
  gridFocused = false,
  onGridFocusChange,
}: Props) {
  const { shopId } = useShop();
  const supabase = createClient();
  const [deals, setDeals] = useState<RestaurantDeal[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const gridRef = useRef<HTMLDivElement>(null);

  const loadDeals = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    setLoadError(null);
    const { deals: rows, error } = await fetchRestaurantDealsForPos(supabase, shopId);
    if (error) {
      setLoadError(error);
      toast.error("Could not load deals", { description: error });
    }
    setDeals(rows);
    setLoading(false);
  }, [shopId, supabase]);

  useEffect(() => {
    void loadDeals();
  }, [loadDeals]);

  useEffect(() => {
    const onRefresh = () => void loadDeals();
    window.addEventListener("restaurant-deals-refresh", onRefresh);
    return () => window.removeEventListener("restaurant-deals-refresh", onRefresh);
  }, [loadDeals]);

  const readyDeals = deals.filter((d) => dealIsPosReady(d));
  const q = searchQuery.trim().toLowerCase();
  const filtered = q
    ? readyDeals.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          (d.description || "").toLowerCase().includes(q)
      )
    : readyDeals;

  useEffect(() => {
    setFocusedIndex(0);
  }, [searchQuery]);

  const focusDealAt = (idx: number) => {
    const clamped = Math.max(0, Math.min(filtered.length - 1, idx));
    setFocusedIndex(clamped);
    requestAnimationFrame(() => {
      gridRef.current
        ?.querySelector(`[data-deal-idx="${clamped}"]`)
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  };

  const gridCols = () => {
    if (typeof window === "undefined") return 2;
    if (window.innerWidth >= 1024) return 3;
    return 2;
  };

  const handleGridKeyDown = (e: React.KeyboardEvent) => {
    const len = filtered.length;
    if (!len) return;
    const cols = gridCols();
    const row = Math.floor(focusedIndex / cols);
    const col = focusedIndex % cols;

    if (e.key === "ArrowRight") {
      e.preventDefault();
      focusDealAt(focusedIndex + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusDealAt(focusedIndex - 1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = (row + 1) * cols + col;
      if (next < len) focusDealAt(next);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const next = (row - 1) * cols + col;
      if (next >= 0) focusDealAt(next);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const deal = filtered[focusedIndex];
      if (deal) onConfigureDeal(deal);
    }
  };

  useEffect(() => {
    const onJump = () => {
      gridRef.current?.focus();
      onGridFocusChange?.(true);
      focusDealAt(focusedIndex);
    };
    window.addEventListener("restaurant-deals-grid-focus", onJump);
    return () => window.removeEventListener("restaurant-deals-grid-focus", onJump);
  }, [focusedIndex, onGridFocusChange]);

  if (loading) {
    return (
      <div className="py-12 flex justify-center">
        <Loader2 className="animate-spin text-orange-600" />
      </div>
    );
  }

  if (readyDeals.length === 0) {
    return (
      <div className="text-center py-12 text-slate-500 text-sm space-y-2">
        {loadError ? (
          <p className="text-red-600 font-semibold">{loadError}</p>
        ) : null}
        {deals.length > 0 ? (
          <p>
            {deals.length} active deal(s) need slot setup (fixed product or choice list) before POS.
          </p>
        ) : (
          <p>No active deals.</p>
        )}
        <p>
          Create or fix combos in{" "}
          <Link href="/dashboard/restaurant/deals" className="text-orange-600 font-semibold">
            Deals & Combos
          </Link>
          .
        </p>
      </div>
    );
  }

  if (filtered.length === 0) {
    return (
      <div className="text-center py-12 text-slate-500 text-sm">
        No deals match &quot;{searchQuery}&quot;.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 h-full min-h-0">
      <p className="text-[10px] text-slate-500 font-semibold px-0.5">
        Alt+D focus · arrows · Enter configure slots
      </p>
      <div
        ref={gridRef}
        tabIndex={0}
        onFocus={() => onGridFocusChange?.(true)}
        onBlur={() => onGridFocusChange?.(false)}
        onKeyDown={handleGridKeyDown}
        className={cn(
          "grid grid-cols-2 lg:grid-cols-3 gap-3 overflow-y-auto pr-1 pb-2 outline-none rounded-xl",
          gridFocused && "ring-2 ring-orange-400/60 ring-offset-2"
        )}
      >
        {filtered.map((deal, idx) => {
          const isFocused = gridFocused && focusedIndex === idx;
          const slots = (deal.restaurant_deal_items || []).map(normalizeDealItem);
          const choiceSlots = slots.filter((s) => s.item_type === "choice").length;

          return (
            <button
              key={deal.id}
              type="button"
              data-deal-idx={idx}
              onClick={() => onConfigureDeal(deal)}
              className={cn(
                "text-left bg-gradient-to-br from-orange-50 to-amber-50/80 border rounded-2xl p-3.5 transition-all flex flex-col min-h-[9rem] shadow-sm",
                isFocused
                  ? "border-orange-500 ring-2 ring-orange-300"
                  : "border-orange-200 hover:border-orange-400 hover:shadow-md"
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 mb-1">
                    <Tag size={11} className="text-orange-600 shrink-0" />
                    <h4 className="font-black text-slate-900 text-xs leading-tight line-clamp-2">
                      {deal.name}
                    </h4>
                  </div>
                  {deal.description && (
                    <p className="text-[9px] text-slate-500 line-clamp-2">{deal.description}</p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div className="text-lg font-black text-orange-700 leading-none">
                    {Number(deal.deal_price).toLocaleString()}
                  </div>
                  <div className="text-[8px] font-bold text-orange-600">
                    SAVE {dealSavingsPercent(Number(deal.original_price), Number(deal.deal_price))}%
                  </div>
                </div>
              </div>

              <ul className="mt-2 space-y-0.5 text-[9px] text-slate-600 flex-1">
                {slots.slice(0, 4).map((i) => {
                  const n = normalizeDealItem(i);
                  const label = slotLabelDisplay(n);
                  if (n.item_type === "choice") {
                    const nOpt = parseAllowedProductIds(n.allowed_product_ids).length;
                    return (
                      <li key={i.id} className="truncate">
                        • {Number(i.quantity)}× {label}
                        {i.size_name ? ` (${i.size_name})` : ""}{" "}
                        <span className="text-violet-700">({nOpt} pick)</span>
                      </li>
                    );
                  }
                  return (
                    <li key={i.id} className="truncate">
                      • {Number(i.quantity)}× {n.products?.name || label}
                      {i.size_name ? ` (${i.size_name})` : ""}
                    </li>
                  );
                })}
                {slots.length > 4 && (
                  <li className="text-slate-400">+{slots.length - 4} more…</li>
                )}
              </ul>

              <div className="mt-2 pt-2 border-t border-orange-200/60 flex items-center justify-between text-[9px] font-bold text-orange-800">
                <span>{choiceSlots > 0 ? `${choiceSlots} choice slot(s)` : "Fixed combo"}</span>
                <span className="inline-flex items-center gap-0.5">
                  <Plus size={11} /> Configure
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}