"use client";

import React from "react";
import { Search, X, RefreshCw, Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

export type BillingBillTab = {
  id: string;
  tableName?: string;
  orderNumber?: string | null;
  totalAmount: number;
  itemCount: number;
  minutesAgo?: string;
  statusLabel?: string;
};

interface RestaurantBillingBillTabBarProps {
  tabs: BillingBillTab[];
  activeBillId: string | null;
  onSelectBill: (billId: string) => void;
  onCloseBill?: (billId: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  language?: "en" | "ur";
  showQueueList?: boolean;
  onToggleQueueList?: () => void;
}

/** Open bills as top tabs (like retail POS PosTabBar / POSRESTURANT QTabWidget). */
export function RestaurantBillingBillTabBar({
  tabs,
  activeBillId,
  onSelectBill,
  onCloseBill,
  searchQuery,
  onSearchChange,
  onRefresh,
  isRefreshing,
  language = "en",
  showQueueList,
  onToggleQueueList,
}: RestaurantBillingBillTabBarProps) {
  return (
    <div className="shrink-0 bg-slate-900 border-b border-slate-800 px-2 py-1.5 flex flex-col sm:flex-row sm:items-center gap-2">
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0 py-0.5">
        <div className="hidden sm:flex items-center gap-1 pr-1 text-slate-400 text-[10px] font-black uppercase tracking-wider shrink-0">
          <Layers size={12} className="text-amber-400" />
          {language === "en" ? "Open bills" : "کھلے بل"}
        </div>

        {tabs.length === 0 ? (
          <span className="text-[11px] text-slate-500 italic px-2">
            {language === "en" ? "No matching bills" : "کوئی بل نہیں"}
          </span>
        ) : (
          tabs.map((tab, idx) => {
            const isActive = tab.id === activeBillId;
            const title =
              tab.tableName ||
              (language === "en" ? "Takeaway" : "ٹیک اوے");
            const orderRef = tab.orderNumber
              ? `#${tab.orderNumber}`
              : tab.id.slice(0, 6).toUpperCase();

            return (
              <div
                key={tab.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectBill(tab.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectBill(tab.id);
                  }
                }}
                className={cn(
                  "group flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold shrink-0 cursor-pointer transition-all",
                  isActive
                    ? "bg-white text-slate-900 border-amber-400 shadow-md ring-1 ring-amber-400/30"
                    : "bg-slate-800/90 text-slate-200 border-slate-700 hover:bg-slate-800"
                )}
                title={
                  language === "en"
                    ? `Bill ${orderRef} · Alt+${idx + 1}`
                    : `بل ${orderRef}`
                }
              >
                {isActive ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                ) : (
                  <span className="h-1 w-1 rounded-full bg-slate-500" />
                )}
                <span className={cn("font-bold truncate max-w-[100px]", isActive ? "text-slate-900" : "")}>
                  {title}
                </span>
                <span
                  className={cn(
                    "font-mono text-[9px] px-1.5 py-0.5 rounded-md shrink-0",
                    isActive ? "bg-amber-50 text-amber-900" : "bg-slate-700 text-slate-300"
                  )}
                >
                  {tab.itemCount} · {Math.round(tab.totalAmount).toLocaleString()}
                </span>
                {idx < 9 && (
                  <span className="hidden md:inline text-[8px] font-mono opacity-40">Alt+{idx + 1}</span>
                )}
                {onCloseBill && tabs.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseBill(tab.id);
                    }}
                    className={cn(
                      "p-0.5 rounded-md",
                      isActive
                        ? "text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        : "text-slate-500 hover:text-rose-400"
                    )}
                    aria-label="Close tab"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
        <div className="relative flex-1 sm:w-44">
          <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-slate-500" />
          <Input
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={language === "en" ? "Search bill..." : "بل تلاش..."}
            className="h-8 pl-8 text-xs bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-500"
          />
        </div>
        {onToggleQueueList && (
          <button
            type="button"
            onClick={onToggleQueueList}
            className="text-[10px] font-bold px-2 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800"
          >
            {showQueueList
              ? language === "en"
                ? "Hide list"
                : "لسٹ چھپائیں"
              : language === "en"
                ? "Show list"
                : "لسٹ دکھائیں"}
          </button>
        )}
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            title={language === "en" ? "Refresh" : "ریفریش"}
          >
            <RefreshCw size={14} className={isRefreshing ? "animate-spin" : ""} />
          </button>
        )}
      </div>
    </div>
  );
}