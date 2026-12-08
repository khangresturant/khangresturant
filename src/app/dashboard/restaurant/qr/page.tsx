"use client";

import React, { useEffect, useState } from "react";
import { Copy, Loader2, QrCode, ExternalLink } from "lucide-react";
import { useShop } from "@/context/ShopContext";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type TableRow = { id: string; name: string; floor_name?: string | null };

function qrImageUrl(url: string, size = 220): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=8&data=${encodeURIComponent(url)}`;
}

export default function RestaurantQrPage() {
  const { shopId } = useShop();
  const supabase = createClient();
  const [tables, setTables] = useState<TableRow[]>([]);
  const [pending, setPending] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [menuScanUrl, setMenuScanUrl] = useState("");
  const [scanHint, setScanHint] = useState("");
  const [lanIp, setLanIp] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/public/scan-base-url")
      .then((r) => r.json())
      .then((d) => {
        if (d.menuUrl) setMenuScanUrl(String(d.menuUrl));
        if (d.hint) setScanHint(String(d.hint));
        if (d.lanIp) setLanIp(String(d.lanIp));
      })
      .catch(() => {
        if (typeof window !== "undefined") {
          const shop =
            process.env.NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID ||
            "0e83faa2-26f9-4776-886c-f593f0f19dc7";
          setMenuScanUrl(
            `${window.location.origin}/public/menu?shop=${encodeURIComponent(shop)}`
          );
        }
      });
  }, [shopId]);

  const load = async () => {
    if (!shopId) return;
    setLoading(true);
    const [tRes, qRes] = await Promise.all([
      supabase
        .from("restaurant_tables")
        .select("id, name, floor_name")
        .eq("shop_id", shopId)
        .order("name"),
      supabase
        .from("restaurant_qr_orders")
        .select("*, restaurant_tables(name)")
        .eq("shop_id", shopId)
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    setTables(tRes.data || []);
    if (!qRes.error) setPending(qRes.data || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [shopId]);

  const copyText = (url: string, label: string) => {
    navigator.clipboard.writeText(url);
    toast.success(`${label} copied`);
  };

  const orderBase =
    menuScanUrl.replace(/\/public\/menu\/?$/, "") || (typeof window !== "undefined" ? window.location.origin : "");

  const copyOrderLink = (tableId: string) => {
    if (!shopId) return;
    const url = `${orderBase}/public/restaurant-order?shop=${shopId}&table=${tableId}`;
    copyText(url, "Table order link");
  };

  const markDone = async (id: string) => {
    await supabase.from("restaurant_qr_orders").update({ status: "accepted" }).eq("id", id);
    load();
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8 py-4 font-sans">
      <section className="rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 to-white p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row gap-5 items-start">
          <div className="shrink-0 rounded-xl border bg-white p-2 shadow">
            {menuScanUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrImageUrl(menuScanUrl, 240)}
                alt="QR code for digital menu"
                width={240}
                height={240}
                className="rounded-lg"
              />
            ) : (
              <Loader2 className="animate-spin text-orange-600 m-16" />
            )}
          </div>
          <div className="flex-1 min-w-0 space-y-3">
            <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
              <QrCode className="text-orange-600" size={22} />
              Digital menu QR (view only)
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              QR uses this PC&apos;s Wi‑Fi address automatically — no shop ID needed.
              Guest phone must be on the <strong>same Wi‑Fi</strong>. View-only menu.
            </p>
            {lanIp && (
              <p className="text-[11px] font-semibold text-orange-800">
                Network: {lanIp}
                {typeof window !== "undefined" &&
                window.location.hostname !== lanIp
                  ? " (QR points here for camera scan)"
                  : ""}
              </p>
            )}
            {scanHint && (
              <p className="text-[10px] text-slate-500 leading-snug">{scanHint}</p>
            )}
            {menuScanUrl && (
              <div className="text-[10px] font-mono break-all text-slate-500 bg-white border rounded-lg px-2 py-1.5">
                {menuScanUrl}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {menuScanUrl && (
                <>
                  <Button
                    size="sm"
                    onClick={() => copyText(menuScanUrl, "Menu QR link")}
                    className="bg-orange-600 hover:bg-orange-700 text-white"
                  >
                    <Copy className="h-3.5 w-3.5 mr-1" /> Copy menu link
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => window.open(menuScanUrl, "_blank", "noopener")}
                  >
                    <ExternalLink className="h-3.5 w-3.5 mr-1" /> Preview menu
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="font-bold text-sm text-slate-800">Optional: table text order QR</h3>
        <p className="text-xs text-slate-500">
          Separate link — guest types items; staff accepts on this page. Not the menu
          display.
        </p>
        {loading ? (
          <Loader2 className="animate-spin" />
        ) : (
          <div className="rounded-2xl border bg-white divide-y">
            {tables.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold">{t.name}</p>
                  <p className="text-xs text-slate-500">{t.floor_name || "Ground"}</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => copyOrderLink(t.id)}>
                  <Copy className="h-3.5 w-3.5 mr-1" /> Copy order link
                </Button>
              </div>
            ))}
            {!tables.length && (
              <p className="p-4 text-xs text-slate-500 text-center">Add tables in Tables master first.</p>
            )}
          </div>
        )}
      </section>

      <div>
        <h3 className="font-bold text-sm mb-2">Pending guest text requests</h3>
        <div className="rounded-2xl border bg-white divide-y">
          {pending.map((p) => (
            <div key={p.id} className="p-4 text-sm flex justify-between gap-3">
              <div>
                <p className="font-semibold">
                  {p.restaurant_tables?.name || "Table"} · {p.guest_name || "Guest"}
                </p>
                <p className="text-xs text-slate-600 mt-1 whitespace-pre-wrap">{p.items_json}</p>
                {p.notes && <p className="text-xs text-amber-700 mt-1">{p.notes}</p>}
              </div>
              <Button size="sm" onClick={() => markDone(p.id)} className="bg-emerald-600 text-white shrink-0">
                Accept
              </Button>
            </div>
          ))}
          {pending.length === 0 && (
            <p className="p-6 text-center text-slate-500 text-sm">No pending QR orders</p>
          )}
        </div>
      </div>
    </div>
  );
}