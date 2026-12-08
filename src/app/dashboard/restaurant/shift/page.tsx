"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useShop } from "@/context/ShopContext";
import { useLanguage } from "@/context/LanguageContext";
import { RestaurantDeskModuleTabs } from "@/components/restaurant/RestaurantDeskModuleTabs";
import { Button } from "@/components/ui/button";
import {
  fetchRestaurantShiftHistory,
  formatShiftSessionLabel,
  loadRestaurantShiftStats,
  type RegisterSessionRow,
  type RestaurantShiftStats,
} from "@/lib/restaurant-register-shift";
import { formatDateTime } from "@/lib/timezone";

type RowWithStats = RegisterSessionRow & { stats?: RestaurantShiftStats };

export default function RestaurantShiftHistoryPage() {
  const { shopId } = useShop();
  const { language } = useLanguage();
  const isEn = language === "en";
  const supabase = createClient();
  const [rows, setRows] = useState<RowWithStats[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!shopId) return;
  const load = useCallback(async () => {
    if (!RESTAURANT_SHIFT_SYSTEM_ENABLED || !shopId) return;
  }, [shopId, supabase]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="h-[100dvh] flex flex-col bg-zinc-100 overflow-hidden">
      <RestaurantDeskModuleTabs language={language} emphasize="shift" />
      <div className="flex-1 overflow-auto p-4 max-w-5xl mx-auto w-full space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-black text-slate-900">
              {isEn ? "Shift history" : "شفٹ کی تاریخ"}
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              {isEn
                ? "Each row is one register session (opened → closed). Full ledger: Cash Registers."
                : "ہر لائن ایک شفٹ۔ مکمل ڈے بک: رجسٹرز۔"}
    if (!RESTAURANT_SHIFT_SYSTEM_ENABLED) {
      router.replace("/dashboard/restaurant/pos");
      return;
    }
    void load();
  }, [router, load]);

  if (!RESTAURANT_SHIFT_SYSTEM_ENABLED) {
    return (
      <div className="flex items-center justify-center min-h-[200px]">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => void load()}>
              {loading ? <Loader2 className="animate-spin" size={14} /> : isEn ? "Refresh" : "ریفریش"}
            </Button>
            <Link href="/dashboard/registers">
              <Button size="sm" className="font-bold gap-1">
                <ExternalLink size={14} />
                {isEn ? "Open daybook" : "ڈے بک کھولیں"}
              </Button>
            </Link>
          </div>
        </div>

        {loading && rows.length === 0 ? (
          <div className="flex justify-center py-16 text-slate-500">
            <Loader2 className="animate-spin" />
          </div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-12">
            {isEn ? "No shifts yet. Use Start shift on the bar above." : "ابھی کوئی شفٹ نہیں۔ اوپر سے شفٹ شروع کریں۔"}
          </p>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-500">
                <tr>
                  <th className="text-left p-3">{isEn ? "Shift" : "شفٹ"}</th>
                  <th className="text-left p-3">{isEn ? "Opened" : "شروع"}</th>
                  <th className="text-left p-3">{isEn ? "Closed" : "ختم"}</th>
                  <th className="text-right p-3">{isEn ? "Orders" : "آرڈر"}</th>
                  <th className="text-right p-3">{isEn ? "Sales" : "فروخت"}</th>
                  <th className="text-right p-3">{isEn ? "Cash" : "نقد"}</th>
                  <th className="text-right p-3">{isEn ? "Close bal." : "بندنگ"}</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50/80">
                    <td className="p-3 font-bold text-slate-800">
                      {formatShiftSessionLabel(r)}
                      <span
                        className={`ml-2 text-[9px] px-1.5 py-0.5 rounded font-black uppercase ${
                          String(r.status).toLowerCase() === "open"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="p-3 text-slate-600">
                      {r.opened_at ? formatDateTime(r.opened_at) : "—"}
                    </td>
                    <td className="p-3 text-slate-600">
                      {r.closed_at ? formatDateTime(r.closed_at) : "—"}
                    </td>
                    <td className="p-3 text-right font-semibold">
                      {r.stats?.paidOrderCount ?? "—"}
                    </td>
                    <td className="p-3 text-right font-semibold">
                      {r.stats != null
                        ? `Rs ${Math.round(r.stats.grossSales).toLocaleString()}`
                        : "—"}
                    </td>
                    <td className="p-3 text-right font-semibold">
                      {r.stats != null
                        ? `Rs ${Math.round(r.stats.cashSales).toLocaleString()}`
                        : "—"}
                    </td>
                    <td className="p-3 text-right font-semibold">
                      {r.closing_balance != null
                        ? `Rs ${Math.round(Number(r.closing_balance)).toLocaleString()}`
                        : "—"}
                    </td>
                    <td className="p-3 text-right">
                      <Link
                        href={`/dashboard/registers`}
                        className="text-indigo-600 font-bold hover:underline"
                      >
                        {isEn ? "Ledger" : "لیجر"}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}