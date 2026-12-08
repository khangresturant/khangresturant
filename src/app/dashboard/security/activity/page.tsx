"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bell, Filter, Loader2, RefreshCw, Shield } from "lucide-react";
import { useShop } from "@/context/ShopContext";
import { canReceiveLeaderNotifications } from "@/lib/notifications/rbac";
import { formatLeaderEventTime } from "@/lib/notifications/format";
import type { ShopNotificationRow } from "@/lib/notifications/types";

const CATEGORIES = ["all", "security", "sales", "purchase", "inventory", "restaurant", "staff"] as const;

const SEVERITY_STYLES: Record<string, string> = {
  critical: "border-rose-200 bg-rose-50/80",
  warning: "border-amber-200 bg-amber-50/80",
  info: "border-slate-200 bg-white",
};

export default function StaffActivityPage() {
  const { shopId, userRole, userName } = useShop();
  const [rows, setRows] = useState<ShopNotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("all");
  const [eventFilter, setEventFilter] = useState<string>("all");

  const isLeader = canReceiveLeaderNotifications({ role: userRole });

  const load = useCallback(async () => {
    if (!shopId || !isLeader) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/shop-notifications?shopId=${encodeURIComponent(shopId)}&limit=150`,
        { cache: "no-store", credentials: "include" }
      );
      if (!res.ok) return;
      const json = await res.json();
      setRows(json?.data?.rows || []);
    } finally {
      setLoading(false);
    }
  }, [shopId, isLeader]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 25000);
    return () => clearInterval(t);
  }, [load]);

  const eventTypes = useMemo(() => {
    const set = new Set(rows.map((r) => r.event_type));
    return ["all", ...Array.from(set).sort()];
  }, [rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (category !== "all" && r.category !== category) return false;
      if (eventFilter !== "all" && r.event_type !== eventFilter) return false;
      return true;
    });
  }, [rows, category, eventFilter]);

  if (!isLeader) {
    return (
      <div className="max-w-lg mx-auto mt-16 p-8 rounded-2xl border border-slate-200 bg-white text-center">
        <Shield className="mx-auto h-10 w-10 text-slate-400 mb-3" />
        <h1 className="text-lg font-black text-slate-800">Leaders only</h1>
        <p className="text-sm text-slate-500 mt-2">
          Staff sign-in, sales, purchases, stock transfers, and catalog edits are visible to shop
          admin, manager, owner, and superadmin roles.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
            <Bell className="h-7 w-7 text-indigo-600" />
            Staff & operations activity
          </h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Live audit feed for {userName || "your shop"} — who signed in, when, and every critical
            sale, purchase, transfer, or catalog change by staff.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-3 items-center p-3 rounded-xl bg-slate-50 border border-slate-100">
        <Filter className="h-4 w-4 text-slate-400" />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as (typeof CATEGORIES)[number])}
          className="text-xs font-bold border border-slate-200 rounded-lg px-2 py-1.5 bg-white"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c === "all" ? "All categories" : c}
            </option>
          ))}
        </select>
        <select
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
          className="text-xs font-bold border border-slate-200 rounded-lg px-2 py-1.5 bg-white"
        >
          {eventTypes.map((ev) => (
            <option key={ev} value={ev}>
              {ev === "all" ? "All event types" : ev.replace(/_/g, " ")}
            </option>
          ))}
        </select>
        <span className="text-[10px] font-bold text-slate-500 ml-auto">
          {filtered.length} event(s)
        </span>
      </div>

      {loading && rows.length === 0 ? (
        <div className="py-20 flex justify-center text-slate-400">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-slate-500 text-center py-12">No matching activity yet.</p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((row) => {
            const actor =
              (row.metadata?.actor_name as string) ||
              (row.metadata?.email as string) ||
              "Staff";
            const when = formatLeaderEventTime(row.created_at);
            const style = SEVERITY_STYLES[row.severity] || SEVERITY_STYLES.info;
            return (
              <li
                key={row.id}
                className={`rounded-xl border p-4 ${style} ${row.read_at ? "opacity-75" : ""}`}
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="text-sm font-black text-slate-900">{row.title}</p>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{row.message}</p>
                  </div>
                  <time className="text-[10px] font-bold text-slate-500 text-right shrink-0">
                    {when}
                  </time>
                </div>
                <div className="flex flex-wrap gap-2 mt-2 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100">{row.category}</span>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                    {row.event_type.replace(/_/g, " ")}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100">By: {actor}</span>
                </div>
                {row.entity_table && row.entity_id && (
                  <EntityLink row={row} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function EntityLink({ row }: { row: ShopNotificationRow }) {
  const href =
    row.entity_table === "invoices"
      ? row.category === "restaurant"
        ? "/dashboard/restaurant/orders"
        : "/dashboard/sales"
      : row.entity_table === "purchase_orders"
        ? "/dashboard/purchase"
      : row.entity_table === "products"
        ? "/dashboard/products"
      : row.entity_table === "warehouses"
        ? "/dashboard/restaurant/warehouse"
        : row.entity_table === "user_profiles"
          ? "/dashboard/staff"
          : "/dashboard";

  return (
    <Link href={href} className="inline-block mt-2 text-[11px] font-bold text-indigo-600 hover:underline">
      Open related screen →
    </Link>
  );
}