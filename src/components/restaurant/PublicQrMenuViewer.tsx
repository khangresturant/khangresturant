"use client";

import React, { useEffect, useState } from "react";
import type {
  PublicMenuDeal,
  PublicMenuItem,
  PublicMenuSection,
} from "@/lib/restaurant/public-menu-snapshot";
import { isPizzaSection } from "@/lib/restaurant/public-menu-snapshot";
import { CheckCircle2, Loader2, Sparkles, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";

function formatRs(n: number): string {
  return `${Math.round(n).toLocaleString()}/-`;
}

function sizeChipLabel(name: string): string {
  if (/small/i.test(name)) return "S";
  if (/medium/i.test(name)) return "M";
  if (/x-large|xlarge|xl/i.test(name)) return "XL";
  if (/large/i.test(name)) return "L";
  if (/half/i.test(name)) return "Half";
  if (/full/i.test(name)) return "Full";
  return name.split(" ")[0];
}

function sizeSubtitle(name: string): string | null {
  const m = name.match(/\(([^)]+)\)/);
  return m ? m[1] : null;
}

export function PublicQrMenuViewer({ shopId }: { shopId?: string }) {
  const [shopName, setShopName] = useState("Menu");
  const [sections, setSections] = useState<PublicMenuSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const menuApi = shopId
          ? `/api/public/restaurant-menu?shop=${encodeURIComponent(shopId)}`
          : "/api/public/restaurant-menu";
        const res = await fetch(menuApi);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Could not load menu");
        if (cancelled) return;
        setShopName(json.shopName || "Menu");
        const list = (json.sections || []) as PublicMenuSection[];
        setSections(list);
        setActiveId(list[0]?.id || "");
      } catch (e: unknown) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Menu unavailable");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shopId]);

  const scrollToSection = (id: string) => {
    setActiveId(id);
    document.getElementById(`menu-section-${id}`)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  if (loading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center gap-3">
        <Loader2 className="animate-spin text-orange-500" size={36} />
        <p className="text-xs font-semibold text-stone-500">Loading menu…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-6 text-center text-sm text-rose-700">
        {error}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f0eb] bg-[radial-gradient(ellipse_at_top,_#fff7ed_0%,_#f4f0eb_55%)] pb-24">
      <div className="max-w-md mx-auto">
        <header className="relative overflow-hidden rounded-b-[2rem] bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 text-white px-5 pt-8 pb-6 shadow-lg shadow-orange-900/20">
          <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10" />
          <div className="absolute -left-4 bottom-0 h-20 w-20 rounded-full bg-black/5" />
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-orange-100">
            Digital menu
          </p>
          <h1 className="text-2xl font-black mt-1 leading-tight drop-shadow-sm">
            {shopName}
          </h1>
          <p className="text-xs mt-2 text-orange-50/95 max-w-[280px] leading-relaxed">
            Browse prices &amp; deals. Order with our staff — this screen is view only.
          </p>
        </header>

        {sections.length > 1 && (
          <div className="sticky top-0 z-30 px-3 py-2.5 bg-[#f4f0eb]/90 backdrop-blur-md border-b border-stone-200/80">
            <div className="flex gap-2 overflow-x-auto pb-0.5 scrollbar-none">
              {sections.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => scrollToSection(s.id)}
                  className={cn(
                    "shrink-0 px-3.5 py-2 rounded-2xl text-[11px] font-bold shadow-sm transition-all",
                    activeId === s.id
                      ? "bg-slate-900 text-white shadow-md scale-[1.02]"
                      : "bg-white text-slate-700 border border-stone-200/90"
                  )}
                >
                  {s.title.replace(/\(.*\)/, "").trim()}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="px-3 pt-5 space-y-8">
          {sections.map((section) => (
            <section
              key={section.id}
              id={`menu-section-${section.id}`}
              className="scroll-mt-24"
            >
              <SectionHeader title={section.title} kind={section.kind} />

              {section.kind === "deals" && section.deals?.length ? (
                <ul className="space-y-4">
                  {section.deals.map((d) => (
                    <DealCard key={d.id} deal={d} />
                  ))}
                </ul>
              ) : null}

              {section.kind === "modifiers" && section.modifiers?.length ? (
                <div className="rounded-3xl bg-white p-1 shadow-md shadow-stone-300/40 border border-stone-100">
                  <ul className="divide-y divide-stone-100">
                    {section.modifiers.map((m) => (
                      <li
                        key={m.id}
                        className="flex justify-between gap-3 px-4 py-3 text-sm"
                      >
                        <span className="font-semibold text-slate-800">{m.name}</span>
                        <span className="font-mono font-black text-orange-700 shrink-0">
                          Rs {formatRs(m.price)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {section.kind === "items" && section.items.length > 0 ? (
                <ul className="space-y-3">
                  {section.items.map((item) => (
                    <MenuItemCard
                      key={item.id}
                      item={item}
                      pizzaStyle={isPizzaSection(section.title)}
                      sectionTitle={section.title}
                    />
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </div>
      </div>

      <footer className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-stone-200 px-4 py-2.5 text-center">
        <p className="text-[10px] font-semibold text-stone-500">
          View only · Prices in PKR · Staff will take your order
        </p>
      </footer>
    </div>
  );
}

function SectionHeader({
  title,
  kind,
}: {
  title: string;
  kind: PublicMenuSection["kind"];
}) {
  const icon =
    kind === "deals" ? (
      <Sparkles className="text-amber-500" size={16} />
    ) : kind === "modifiers" ? (
      <UtensilsCrossed className="text-orange-600" size={16} />
    ) : null;

  const hint =
    title.toLowerCase().includes("premium") ||
    title.toLowerCase().includes("ultimate")
      ? "No Small size on this crust line"
      : null;

  return (
    <div className="mb-4">
      <div className="flex items-center gap-2">
        {icon}
        <h2 className="text-base font-black text-slate-900 tracking-tight">
          {title}
        </h2>
      </div>
      {hint && (
        <p className="text-[10px] text-amber-800 font-medium mt-1 ml-6">{hint}</p>
      )}
      <div className="h-1 w-12 rounded-full bg-gradient-to-r from-orange-500 to-amber-400 mt-2 ml-0.5" />
    </div>
  );
}

function MenuItemCard({
  item,
  pizzaStyle,
  sectionTitle,
}: {
  item: PublicMenuItem;
  pizzaStyle: boolean;
  sectionTitle: string;
}) {
  const multi = item.sizes.length > 1;

  return (
    <li className="rounded-3xl bg-white p-4 shadow-[0_8px_24px_-8px_rgba(28,25,23,0.2)] border border-stone-100/80">
      <p className="font-bold text-slate-900 text-[15px] leading-snug pr-2">
        {item.name}
      </p>
      {item.note && (
        <p className="text-[10px] text-stone-500 mt-1">{item.note}</p>
      )}

      {multi ? (
        <div className="mt-3">
          <p className="text-[9px] font-bold uppercase tracking-wider text-stone-400 mb-2">
            {pizzaStyle ? "Sizes & prices" : "Options"}
          </p>
          <div className="flex flex-wrap gap-2">
            {item.sizes.map((s) => (
              <SizePriceChip key={s.name} size={s} compact={!pizzaStyle} />
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-3 inline-flex items-baseline gap-2 rounded-2xl bg-orange-50 px-3 py-2 border border-orange-100">
          <span className="text-[10px] font-bold text-orange-800/80 uppercase">
            {item.sizes[0]?.name || "Regular"}
          </span>
          <span className="font-mono font-black text-lg text-orange-700">
            Rs {formatRs(item.sizes[0]?.price ?? item.fromPrice)}
          </span>
        </div>
      )}

      {pizzaStyle && multi && sectionTitle.toLowerCase().includes("trending") && (
        <p className="text-[9px] text-stone-400 mt-2">
          Small 7&quot; · Medium 10&quot; · Large 13&quot; · X-Large 16&quot;
        </p>
      )}
    </li>
  );
}

function SizePriceChip({
  size,
  compact,
}: {
  size: { name: string; price: number };
  compact?: boolean;
}) {
  const sub = sizeSubtitle(size.name);
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center min-w-[4.25rem] rounded-2xl border text-center transition-transform",
        compact
          ? "bg-stone-50 border-stone-200 px-2.5 py-2"
          : "bg-gradient-to-b from-white to-orange-50/80 border-orange-100 px-3 py-2.5 shadow-sm"
      )}
    >
      <span className="text-[11px] font-black text-slate-800">
        {compact ? size.name : sizeChipLabel(size.name)}
      </span>
      {sub && !compact && (
        <span className="text-[8px] font-semibold text-stone-400 leading-none mt-0.5">
          {sub}
        </span>
      )}
      <span
        className={cn(
          "font-mono font-black mt-1",
          compact ? "text-[11px] text-orange-800" : "text-xs text-orange-700"
        )}
      >
        {formatRs(size.price)}
      </span>
    </div>
  );
}

function DealCard({ deal }: { deal: PublicMenuDeal }) {
  const savings =
    deal.originalPrice && deal.originalPrice > deal.price
      ? deal.originalPrice - deal.price
      : 0;

  return (
    <li className="rounded-3xl overflow-hidden bg-white shadow-[0_10px_32px_-10px_rgba(180,83,9,0.35)] border border-amber-100">
      <div className="bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-3 flex justify-between items-start gap-3">
        <div>
          <p className="font-black text-white text-sm leading-snug">{deal.name}</p>
          {savings > 0 && (
            <p className="text-[10px] font-semibold text-amber-100 mt-0.5">
              Was Rs {formatRs(deal.originalPrice!)} · save Rs {formatRs(savings)}
            </p>
          )}
        </div>
        <div className="shrink-0 rounded-2xl bg-white px-3 py-1.5 shadow-md">
          <p className="text-[9px] font-bold text-orange-600 uppercase">Deal</p>
          <p className="font-mono font-black text-orange-700 text-base leading-tight">
            Rs {formatRs(deal.price)}
          </p>
        </div>
      </div>

      <div className="p-4 space-y-3">
        {deal.description && (
          <p className="text-[11px] text-stone-600 leading-relaxed border-b border-stone-100 pb-3">
            {deal.description}
          </p>
        )}

        <p className="text-[9px] font-bold uppercase tracking-wider text-stone-400">
          What&apos;s included
        </p>

        <ul className="space-y-2.5">
          {deal.slots.map((slot, idx) => (
            <li
              key={`${deal.id}-slot-${idx}`}
              className="rounded-2xl border border-stone-100 bg-stone-50/80 p-3"
            >
              <div className="flex items-start gap-2">
                {slot.kind === "fixed" ? (
                  <CheckCircle2 className="shrink-0 text-emerald-600 mt-0.5" size={16} />
                ) : (
                  <span className="shrink-0 mt-0.5 rounded-md bg-amber-100 text-amber-900 text-[8px] font-black uppercase px-1.5 py-0.5">
                    Pick 1
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-800">{slot.label}</p>
                  {slot.kind === "fixed" && slot.fixedLine && (
                    <p className="text-[11px] text-slate-600 mt-0.5 font-medium">
                      {slot.fixedLine}
                    </p>
                  )}
                  {slot.kind === "choice" && (
                    <>
                      {slot.sizeName && (
                        <p className="text-[10px] text-stone-500 mt-0.5">
                          Size: <span className="font-semibold">{slot.sizeName}</span>
                          {slot.quantity > 1 ? ` · Qty ${slot.quantity}` : ""}
                        </p>
                      )}
                      {slot.choiceOptions && slot.choiceOptions.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {slot.choiceOptions.map((name) => (
                            <span
                              key={name}
                              className="text-[10px] font-semibold rounded-xl bg-white border border-amber-200 text-amber-950 px-2 py-1 shadow-sm"
                            >
                              {name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[10px] text-stone-500 mt-1 italic">
                          Choose from menu flavours (see staff)
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}
