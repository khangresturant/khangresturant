"use client";

import React, { useEffect, useRef } from "react";
import type { MenuSize } from "@/lib/restaurant-deals";
import {
  variationOptionsForPos,
  type PosVariationOption,
} from "@/lib/restaurant-pos-customize";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

type DBProduct = {
  id: string;
  name: string;
  sale_price_single: number;
  purchase_price_single?: number;
  not_discounted?: boolean;
  unit?: string | null | undefined;
  current_stock?: number;
};

/** Inline size row + qty under product name (no full-screen modal). */
export function RestaurantPosInlineProductAdd({
  product,
  sizes,
  selectedSizeName,
  qtyText,
  onSelectSize,
  onQtyChange,
  onQtyEnter,
  language,
  highlightedSizeName,
}: {
  product: DBProduct;
  sizes: MenuSize[];
  selectedSizeName: string | null;
  qtyText: string;
  onSelectSize: (sizeName: string) => void;
  onQtyChange: (v: string) => void;
  onQtyEnter: () => void;
  language: "en" | "ur";
  /** Keyboard focus ring on size chip (grid navigation). */
  highlightedSizeName?: string | null;
}) {
  const qtyRef = useRef<HTMLInputElement>(null);
  const variations = variationOptionsForPos(product, sizes);

  useEffect(() => {
    if (selectedSizeName && qtyRef.current) {
      qtyRef.current.focus();
      qtyRef.current.select();
    }
  }, [selectedSizeName]);

  const baseOnly = !sizes.length;

  return (
    <div
      className="mt-2 pt-2 border-t border-slate-200 space-y-2"
      onClick={(e) => e.stopPropagation()}
    >
      <p className="text-[8px] font-bold text-slate-500 uppercase tracking-wide">
        {baseOnly
          ? language === "en"
            ? "Base · Standard"
            : "بیس"
          : language === "en"
            ? "Sizes"
            : "سائز"}
      </p>
      <div className="flex flex-wrap gap-1">
        {variations.map((v) => (
          <button
            key={v.name}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectSize(v.name);
            }}
            className={cn(
              "px-2 py-1 text-[10px] font-bold rounded-lg border transition-colors",
              selectedSizeName === v.name
                ? "bg-slate-900 text-white border-slate-900"
                : highlightedSizeName === v.name
                  ? "bg-blue-100 text-blue-900 border-blue-500 ring-1 ring-blue-400"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            )}
          >
            {v.name}
            <span className="block font-mono text-[8px] opacity-80">
              {v.absolutePrice.toLocaleString()}
            </span>
          </button>
        ))}
      </div>
      {selectedSizeName && (
        <div>
          <label className="text-[9px] font-bold text-slate-500 uppercase">
            {language === "en" ? "Qty · Enter to add" : "مقدار · Enter"}
          </label>
          <Input
            ref={qtyRef}
            type="text"
            inputMode="numeric"
            value={qtyText}
            onChange={(e) => onQtyChange(e.target.value.replace(/[^\d]/g, "") || "")}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onQtyEnter();
              }
            }}
            className="h-8 text-center text-sm font-black font-mono mt-0.5"
          />
        </div>
      )}
    </div>
  );
}

export type SearchQuickAddState = {
  product: DBProduct;
  sizes: MenuSize[];
  step: "size" | "qty";
  sizeIndex: number;
  qtyText: string;
  loadingSizes?: boolean;
  /** User confirmed size (Enter or click) — blocks skip-to-qty with index 0. */
  sizeConfirmed?: boolean;
};

/** Small popup for search pick: size (arrows) → qty → Enter add. */
export function RestaurantPosSearchQuickAdd({
  state,
  searchInputRef,
  onSizeIndexChange,
  onConfirmSize,
  onPickSizeAtIndex,
  onQtyChange,
  onQtyEnter,
  onCancel,
  language,
}: {
  state: SearchQuickAddState;
  /** When focus stays in POS search bar, parent handles ↑↓/Enter for size step. */
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onSizeIndexChange: (index: number) => void;
  onConfirmSize: () => void;
  onPickSizeAtIndex: (index: number) => void;
  onQtyChange: (v: string) => void;
  onQtyEnter: () => void;
  onCancel: () => void;
  language: "en" | "ur";
}) {
  const qtyRef = useRef<HTMLInputElement>(null);
  const sizePanelOpenedAtRef = useRef(0);
  const variations: PosVariationOption[] = variationOptionsForPos(state.product, state.sizes);
  const hasDbSizes = (state.sizes?.length ?? 0) > 0;
  const showSizePicker = hasDbSizes && !state.sizeConfirmed;

  useEffect(() => {
    if (!state.loadingSizes && hasDbSizes) {
      sizePanelOpenedAtRef.current = Date.now();
    }
  }, [state.loadingSizes, hasDbSizes, state.product.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!showSizePicker) return;
      const active = document.activeElement;
      if (
        searchInputRef?.current &&
        active === searchInputRef.current
      ) {
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        onSizeIndexChange(Math.min(variations.length - 1, state.sizeIndex + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        onSizeIndexChange(Math.max(0, state.sizeIndex - 1));
      } else if (e.key === "Enter") {
        if (Date.now() - sizePanelOpenedAtRef.current < 320) return;
        e.preventDefault();
        onConfirmSize();
      } else if (e.key === "Escape") {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    showSizePicker,
    state.sizeIndex,
    variations.length,
    onConfirmSize,
    onCancel,
    onSizeIndexChange,
    searchInputRef,
  ]);

  useEffect(() => {
    if (!showSizePicker && state.step === "qty" && qtyRef.current) {
      qtyRef.current.focus();
      qtyRef.current.select();
    }
  }, [showSizePicker, state.step]);

  const selected = variations[state.sizeIndex] || variations[0];

  return (
    <div className="absolute left-0 right-0 top-full mt-1 z-40">
      <div className="bg-white border border-slate-200 shadow-xl rounded-xl p-3 text-xs max-w-sm">
        <p className="font-bold text-slate-800 truncate mb-2">{state.product.name}</p>
        {state.loadingSizes ? (
          <p className="flex items-center gap-2 text-slate-500 py-3">
            <Loader2 className="animate-spin shrink-0" size={14} />
            {language === "en" ? "Loading sizes…" : "سائز لوڈ…"}
          </p>
        ) : showSizePicker ? (
          <>
            <p className="text-[10px] text-slate-500 mb-1.5">
              {language === "en"
                ? "↑↓ size · Enter or click size · then qty"
                : "↑↓ سائز · Enter یا کلک · پھر مقدار"}
            </p>
            <ul className="space-y-1">
              {variations.map((v, i) => (
                <li key={v.name}>
                  <button
                    type="button"
                    onClick={() => onPickSizeAtIndex(i)}
                    className={cn(
                      "w-full px-2 py-1.5 rounded-lg font-bold flex justify-between text-left",
                      i === state.sizeIndex
                        ? "bg-blue-600 text-white"
                        : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                    )}
                  >
                    <span>{v.name}</span>
                    <span className="font-mono">Rs {v.absolutePrice.toLocaleString()}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="text-[9px] text-slate-400 mt-2">
              {language === "en" ? "Highlight:" : "منتخب:"} {selected?.name}
            </p>
          </>
        ) : (
          <>
            {hasDbSizes && selected?.name ? (
              <p className="text-[10px] text-slate-500 mb-1">
                {language === "en" ? `Size: ${selected.name}` : `سائز: ${selected.name}`}
              </p>
            ) : selected?.name ? (
              <p className="text-[10px] text-slate-500 mb-1">
                {language === "en"
                  ? `${selected.name} · Rs ${selected.absolutePrice.toLocaleString()}`
                  : `${selected.name}`}
              </p>
            ) : null}
            <label className="text-[10px] font-bold text-slate-500 uppercase">
              {language === "en" ? "Quantity · Enter add" : "مقدار · Enter"}
            </label>
            <Input
              ref={qtyRef}
              value={state.qtyText}
              onChange={(e) => onQtyChange(e.target.value.replace(/[^\d]/g, "") || "")}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onQtyEnter();
                } else if (e.key === "Escape") {
                  onCancel();
                }
              }}
              className="h-9 text-center font-black font-mono text-base mt-1"
            />
          </>
        )}
        <button
          type="button"
          onClick={onCancel}
          className="mt-2 text-[10px] text-slate-400 hover:text-slate-600"
        >
          Esc {language === "en" ? "cancel" : "منسوخ"}
        </button>
      </div>
    </div>
  );
}