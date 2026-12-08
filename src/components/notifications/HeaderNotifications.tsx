"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, AlertTriangle, Loader2 } from "lucide-react";
import Link from "next/link";
import { useShop } from "@/context/ShopContext";
import { createClient } from "@/lib/supabase/client";
import {
  isLowStockAlertProduct,
  isOutOfStockTrackedProduct,
} from "@/lib/inventory-stock-alerts";
import type { ShopNotificationRow } from "@/lib/notifications/types";
import { isLeaderNotificationRole } from "@/lib/notifications/rbac";
import { formatLeaderEventTime } from "@/lib/notifications/format";

const SEVERITY_STYLES: Record<string, string> = {
  critical: "bg-rose-50/80 border-rose-100 text-rose-800",
  warning: "bg-amber-50/80 border-amber-100 text-amber-900",
  info: "bg-slate-50/80 border-slate-100 text-slate-800",
};

function formatFetchError(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    const msg = String((err as { message?: string }).message || "").trim();
    if (msg) return msg;
  }
  if (err && typeof err === "object" && "details" in err) {
    return String((err as { details?: string }).details || "request_failed");
  }
  return String(err ?? "request_failed");
}

function isIgnorableStockFetchError(err: unknown): boolean {
  const name = err && typeof err === "object" ? (err as { name?: string }).name : "";
  if (name === "AbortError") return true;
  const msg = formatFetchError(err).toLowerCase();
  return (
    msg.includes("abort") ||
    msg.includes("failed to fetch") ||
    msg.includes("network") ||
    msg.includes("timeout")
  );
}

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function HeaderNotifications({ onDark = false }: { onDark?: boolean }) {
  const { shopId, userRole, loading: shopLoading } = useShop();
  const [isOpen, setIsOpen] = useState(false);
  const [lowStockItems, setLowStockItems] = useState<any[]>([]);
  const [outOfStockItems, setOutOfStockItems] = useState<any[]>([]);
  const [txnRows, setTxnRows] = useState<ShopNotificationRow[]>([]);
  const [txnLoading, setTxnLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const showTxnFeed = isLeaderNotificationRole(userRole);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  /** One stable dep: null while shop context still loading (avoids HMR / dep-array size issues). */
  const lowStockFetchShopId =
    shopId && !shopLoading ? shopId : null;

  useEffect(() => {
    if (!lowStockFetchShopId) return;

    const supabase = createClient();
    let cancelled = false;
    const activeShopId = lowStockFetchShopId;

    async function fetchLowStock() {
      try {
        const { data, error } = await supabase
          .from("products")
          .select("id, name, current_stock, min_stock_level")
          .eq("shop_id", activeShopId)
          .gt("min_stock_level", 0);

        if (error) {
          throw new Error(error.message || error.code || "products_fetch_failed");
        }
        if (cancelled) return;

        const rows = data || [];
        setLowStockItems(rows.filter(isLowStockAlertProduct));
        setOutOfStockItems(rows.filter(isOutOfStockTrackedProduct));
      } catch (err) {
        if (cancelled || isIgnorableStockFetchError(err)) return;
        console.warn("Low stock alerts:", formatFetchError(err));
      }
    }

    void fetchLowStock();
    const interval = setInterval(() => void fetchLowStock(), 30000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [lowStockFetchShopId]);

  const loadTxnNotifications = useCallback(async () => {
    if (!shopId || !showTxnFeed) {
      setTxnRows([]);
      return;
    }
    setTxnLoading(true);
    try {
      const res = await fetch(
        `/api/shop-notifications?shopId=${encodeURIComponent(shopId)}`,
        { cache: "no-store", credentials: "include" }
      );
      if (!res.ok) return;
      const json = await res.json();
      setTxnRows(json?.data?.rows || []);
    } catch {
      /* table may not exist on older DB */
    } finally {
      setTxnLoading(false);
    }
  }, [shopId, showTxnFeed]);

  useEffect(() => {
    loadTxnNotifications();
    const interval = setInterval(loadTxnNotifications, 20000);
    return () => clearInterval(interval);
  }, [loadTxnNotifications]);

  const markAllTxnRead = async () => {
    if (!shopId || !txnRows.some((r) => !r.read_at)) return;
    const unreadIds = txnRows.filter((r) => !r.read_at).map((r) => r.id);
    try {
      await fetch("/api/shop-notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shopId, ids: unreadIds }),
        credentials: "include",
      });
      setTxnRows((prev) => prev.map((r) => ({ ...r, read_at: r.read_at || new Date().toISOString() })));
    } catch {
      /* ignore */
    }
  };

  const unreadTxn = txnRows.filter((r) => !r.read_at).length;
  const stockAlertCount = lowStockItems.length + outOfStockItems.length;
  const badgeCount = stockAlertCount + (showTxnFeed ? unreadTxn : 0);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setIsOpen((v) => !v);
          if (!isOpen) void loadTxnNotifications();
        }}
        className={`relative p-2 rounded-xl transition-all cursor-pointer ${
          onDark
            ? "bg-white/15 hover:bg-white/25 border border-white/20 text-white"
            : "hover:bg-slate-100 border border-slate-200"
        }`}
        title="Notifications, stock & transaction alerts"
      >
        <Bell size={20} className={onDark ? "text-white" : "text-slate-655"} />
        {badgeCount > 0 && (
          <div className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 border-2 border-white text-[9px] font-black text-white flex items-center justify-center">
            {badgeCount > 9 ? "9+" : badgeCount}
          </div>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-12 w-[22rem] max-w-[calc(100vw-2rem)] bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-2xl rounded-2xl p-4 z-50 transition-all flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <p className="text-xs font-black text-slate-800">Enterprise notifications</p>
              {showTxnFeed && (
                <Link
                  href="/dashboard/security/activity"
                  className="text-[10px] font-bold text-indigo-600 hover:underline"
                  onClick={() => setIsOpen(false)}
                >
                  Full audit log →
                </Link>
              )}
            </div>
            {badgeCount > 0 && (
              <span className="text-[10px] font-black text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                {badgeCount} active
              </span>
            )}
          </div>

          {!showTxnFeed && (
            <p className="text-[10px] text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-2">
              Your role receives inventory alerts only. Leaders (admin, manager, owner, superadmin) see orders, sales, login, and warehouse alerts.
            </p>
          )}

          {showTxnFeed && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Critical transactions (RBAC)
                </p>
                {unreadTxn > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllTxnRead()}
                    className="text-[10px] font-bold text-indigo-600 hover:underline"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-44 overflow-y-auto flex flex-col gap-2">
                {txnLoading && txnRows.length === 0 ? (
                  <div className="py-4 flex justify-center text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </div>
                ) : txnRows.length === 0 ? (
                  <p className="text-[11px] text-slate-400 py-2 text-center">
                    No leader alerts yet.
                  </p>
                ) : (
                  txnRows.slice(0, 12).map((row) => (
                    <div
                      key={row.id}
                      className={`flex flex-col gap-0.5 p-2.5 rounded-xl border text-left text-xs ${
                        SEVERITY_STYLES[row.severity] || SEVERITY_STYLES.info
                      } ${row.read_at ? "opacity-70" : ""}`}
                    >
                      <div className="flex justify-between gap-2">
                        <p className="font-bold leading-tight">{row.title}</p>
                        <span
                          className="text-[9px] text-slate-500 shrink-0"
                          title={formatLeaderEventTime(row.created_at)}
                        >
                          {formatRelativeTime(row.created_at)}
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug opacity-90">{row.message}</p>
                      {(row.metadata?.actor_name as string) && (
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          User: {String(row.metadata?.actor_name)}
                        </p>
                      )}
                      {row.entity_table && row.entity_id && (
                        <Link
                          href={
                            row.entity_table === "invoices"
                              ? row.category === "restaurant"
                                ? "/dashboard/restaurant/orders"
                                : "/dashboard/sales"
                              : row.entity_table === "purchase_orders"
                                ? "/dashboard/purchase"
                                : row.entity_table === "warehouses"
                                  ? "/dashboard/restaurant/warehouse"
                                  : row.entity_table === "products"
                                    ? "/dashboard/products"
                                    : row.entity_table === "user_profiles"
                                      ? "/dashboard/staff"
                                      : "/dashboard/security/activity"
                          }
                          className="text-[10px] font-bold text-indigo-600 mt-0.5 hover:underline"
                        >
                          View in dashboard →
                        </Link>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          <div className="border-t border-slate-100 pt-2">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-2">
              Inventory alerts
            </p>
          </div>

          <div className="max-h-40 overflow-y-auto flex flex-col gap-2">
            {stockAlertCount === 0 ? (
              <p className="text-[11px] text-slate-400 py-2 text-center">Stock levels healthy.</p>
            ) : (
              <>
                {lowStockItems.map((item) => (
                  <div
                    key={`low-${item.id}`}
                    className="flex gap-2.5 p-2.5 rounded-xl bg-amber-50/50 border border-amber-100/50 text-xs"
                  >
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-slate-800">Low stock</p>
                      <p className="text-slate-600 text-[11px] mt-0.5">
                        <strong>{item.name}</strong> — {Number(item.current_stock || 0).toFixed(0)} left
                      </p>
                    </div>
                  </div>
                ))}
                {outOfStockItems.map((item) => (
                  <div
                    key={`out-${item.id}`}
                    className="flex gap-2.5 p-2.5 rounded-xl bg-red-50/50 border border-red-100/50 text-xs"
                  >
                    <AlertTriangle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-slate-800">Out of stock</p>
                      <p className="text-slate-600 text-[11px] mt-0.5">
                        <strong>{item.name}</strong>
                      </p>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}