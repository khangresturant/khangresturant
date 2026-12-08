"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Clock, Loader2, Play, Square, Wallet, History } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useShop } from "@/context/ShopContext";
import { useLanguage } from "@/context/LanguageContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  RESTAURANT_SHIFT_SYSTEM_ENABLED,
  closeRestaurantShift,
  formatShiftSessionLabel,
  loadRestaurantShiftStats,
  openRestaurantShift,
  type RestaurantShiftStats,
} from "@/lib/restaurant-register-shift";
import { formatDateTime } from "@/lib/timezone";
import { useRestaurantShift } from "@/components/restaurant/RestaurantShiftContext";
import { formatAppError } from "@/lib/errors/format-app-error";

export function RestaurantShiftBar() {
  if (!RESTAURANT_SHIFT_SYSTEM_ENABLED) return null;

  const { shopId, userId } = useShop();
  const { language } = useLanguage();
  const isEn = language === "en";
  const supabase = createClient();
  const { session, loading, refresh } = useRestaurantShift();

  const [openModal, setOpenModal] = useState(false);
  const [closeModal, setCloseModal] = useState(false);
  const [openingFloat, setOpeningFloat] = useState("");
  const [shiftName, setShiftName] = useState("");
  const [countedCash, setCountedCash] = useState("");
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<RestaurantShiftStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  const handleOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopId) return;
    setBusy(true);
    try {
      await openRestaurantShift(supabase, {
        shopId,
        userId: userId || null,
        openingFloat: Number(openingFloat) || 0,
        shiftLabel: shiftName.trim() || undefined,
      });
      toast.success(isEn ? "Shift opened." : "شفٹ شروع ہو گئی۔");
      setOpenModal(false);
      setOpeningFloat("");
      setShiftName("");
      await refresh();
    } catch (err: unknown) {
      toast.error(formatAppError(err));
    } finally {
      setBusy(false);
    }
  };

  const openCloseFlow = async () => {
    if (!session || !shopId) return;
    setCloseModal(true);
    setCountedCash("");
    setLoadingStats(true);
    try {
      const s = await loadRestaurantShiftStats(supabase, shopId, session);
      setStats(s);
      setCountedCash(String(Math.round(s.expectedCashInDrawer)));
    } catch (err: unknown) {
      toast.error(formatAppError(err));
      setStats(null);
    } finally {
      setLoadingStats(false);
    }
  };

  const handleClose = async () => {
    if (!session) return;
    setBusy(true);
    try {
      await closeRestaurantShift(supabase, {
        sessionId: session.id,
        closingBalance: Number(countedCash) || 0,
        expectedClosingBalance: stats?.expectedCashInDrawer,
      });
      toast.success(isEn ? "Shift closed." : "شفٹ بند ہو گئی۔");
      setCloseModal(false);
      setStats(null);
      await refresh();
    } catch (err: unknown) {
      toast.error(formatAppError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="shrink-0 border-b border-amber-900/40 bg-gradient-to-r from-amber-950 via-zinc-950 to-zinc-950 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] min-w-0">
          <Clock size={14} className="text-amber-400 shrink-0" />
          {loading ? (
            <span className="text-zinc-400 font-semibold flex items-center gap-1">
              <Loader2 size={12} className="animate-spin" />{" "}
              {isEn ? "Shift…" : "شفٹ…"}
            </span>
          ) : session ? (
            <div className="min-w-0">
              <span className="text-emerald-400 font-black uppercase tracking-wide">
                {isEn ? "Shift open" : "شفٹ کھلی"}
              </span>
              <span className="text-zinc-400 mx-1.5">·</span>
              <span className="text-zinc-200 font-bold truncate">
                {formatShiftSessionLabel(session)}
              </span>
              <span className="text-zinc-500 mx-1.5 hidden sm:inline">·</span>
              <span className="text-zinc-400 hidden sm:inline">
                {session.opened_at
                  ? formatDateTime(session.opened_at)
                  : "—"}
              </span>
              <span className="text-zinc-500 mx-1.5">·</span>
              <span className="text-amber-200/90 font-semibold">
                {isEn ? "Float" : "فلوٹ"} Rs{" "}
                {Number(session.opening_balance || 0).toLocaleString()}
              </span>
            </div>
          ) : (
            <span className="text-amber-300 font-bold">
              {isEn
                ? "No shift open — start shift to link sales to this session"
                : "کوئی شفٹ نہیں — فروخت لنک کرنے کے لیے شفٹ شروع کریں"}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Link href="/dashboard/restaurant/shift">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-[10px] font-bold border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
            >
              <History size={12} className="mr-1" />
              {isEn ? "History" : "تاریخ"}
            </Button>
          </Link>
          <Link href="/dashboard/registers">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-[10px] font-bold border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hidden md:inline-flex"
            >
              {isEn ? "Daybook ledger" : "ڈے بک"}
            </Button>
          </Link>
          {!session ? (
            <Button
              type="button"
              size="sm"
              className="h-7 text-[10px] font-black bg-emerald-600 hover:bg-emerald-500"
              onClick={() => setOpenModal(true)}
            >
              <Play size={12} className="mr-1" />
              {isEn ? "Start shift" : "شفٹ شروع"}
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              className="h-7 text-[10px] font-black bg-rose-600 hover:bg-rose-500"
              onClick={() => void openCloseFlow()}
            >
              <Square size={12} className="mr-1" />
              {isEn ? "End shift" : "شفٹ ختم"}
            </Button>
          )}
        </div>
      </div>

      {openModal && (
        <div className="fixed inset-0 z-[200] bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleOpen}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-5 space-y-4"
          >
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Wallet size={16} className="text-emerald-600" />
              {isEn ? "Start restaurant shift" : "ریستوران شفٹ شروع"}
            </h3>
            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase">
                {isEn ? "Opening cash in drawer (Rs)" : "ڈرائر میں نقد (Rs)"}
              </label>
              <Input
                type="number"
                min={0}
                step={1}
                value={openingFloat}
                onChange={(e) => setOpeningFloat(e.target.value)}
                className="mt-1 h-10"
                required
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase">
                {isEn ? "Shift name (optional)" : "شفٹ نام (اختیاری)"}
              </label>
              <Input
                placeholder={isEn ? "Morning / Evening" : "صبح / شام"}
                value={shiftName}
                onChange={(e) => setShiftName(e.target.value)}
                className="mt-1 h-10"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpenModal(false)}
              >
                {isEn ? "Cancel" : "منسوخ"}
              </Button>
              <Button type="submit" disabled={busy} className="font-bold">
                {busy ? <Loader2 className="animate-spin" size={16} /> : isEn ? "Open" : "کھولیں"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {closeModal && session && (
        <div className="fixed inset-0 z-[200] bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-sm font-black text-slate-900">
              {isEn ? "End shift — summary" : "شفٹ ختم — خلاصہ"}
            </h3>
            {loadingStats || !stats ? (
              <div className="flex items-center gap-2 text-slate-500 text-sm py-6">
                <Loader2 className="animate-spin" size={18} />
                {isEn ? "Calculating…" : "حساب…"}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <Stat label={isEn ? "Orders (paid)" : "آرڈر (ادا)"} value={String(stats.paidOrderCount)} />
                <Stat label={isEn ? "Gross sales" : "فروخت"} value={`Rs ${Math.round(stats.grossSales).toLocaleString()}`} />
                <Stat label={isEn ? "Cash" : "نقد"} value={`Rs ${Math.round(stats.cashSales).toLocaleString()}`} />
                <Stat label={isEn ? "Card" : "کارڈ"} value={`Rs ${Math.round(stats.cardSales).toLocaleString()}`} />
                <Stat label={isEn ? "Bank/Online" : "بینک"} value={`Rs ${Math.round(stats.bankSales + stats.onlineSales).toLocaleString()}`} />
                <Stat label={isEn ? "Credit" : "ادھار"} value={`Rs ${Math.round(stats.creditSales).toLocaleString()}`} />
                <Stat label={isEn ? "Expenses" : "خرچ"} value={`Rs ${Math.round(stats.expenses).toLocaleString()}`} />
                <Stat label={isEn ? "Purchases (cash)" : "خرید"} value={`Rs ${Math.round(stats.purchases).toLocaleString()}`} />
                <div className="col-span-2 p-2 rounded-xl bg-indigo-50 border border-indigo-100">
                  <div className="text-[10px] font-bold text-indigo-500 uppercase">
                    {isEn ? "Expected cash in drawer" : "متوقع نقد"}
                  </div>
                  <div className="text-lg font-black text-indigo-900">
                    Rs {Math.round(stats.expectedCashInDrawer).toLocaleString()}
                  </div>
                </div>
              </div>
            )}
            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase">
                {isEn ? "Counted cash (Rs)" : "گنتی شدہ نقد"}
              </label>
              <Input
                type="number"
                min={0}
                value={countedCash}
                onChange={(e) => setCountedCash(e.target.value)}
                className="mt-1 h-10 font-bold"
              />
              {stats && (
                <p className="text-[10px] text-slate-500 mt-1">
                  {isEn ? "Variance" : "فرق"}: Rs{" "}
                  {(
                    Number(countedCash || 0) - stats.expectedCashInDrawer
                  ).toLocaleString()}
                </p>
              )}
            </div>
            <div className="flex gap-2 justify-end">
              <Button type="button" variant="outline" onClick={() => setCloseModal(false)}>
                {isEn ? "Cancel" : "منسوخ"}
              </Button>
              <Button
                type="button"
                className="bg-rose-600 hover:bg-rose-500 font-bold"
                disabled={busy || loadingStats}
                onClick={() => void handleClose()}
              >
                {busy ? <Loader2 className="animate-spin" size={16} /> : isEn ? "Close shift" : "شفٹ بند"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
      <div className="text-[9px] font-bold text-slate-400 uppercase">{label}</div>
      <div className="font-black text-slate-800">{value}</div>
    </div>
  );
}