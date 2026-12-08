"use client";

import { usePathname } from "next/navigation";
import { Layers, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

const QUICK_ROUTES = [
  { label: "POS", path: "/dashboard/pos" },
  { label: "Sales", path: "/dashboard/sales" },
  { label: "Purchase", path: "/dashboard/purchase" },
  { label: "Products", path: "/dashboard/products" },
  { label: "Reports", path: "/dashboard/reports" },
] as const;

export function ElectronDesktopTabs() {
  const pathname = usePathname();
  const [isElectron, setIsElectron] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setIsElectron(
      typeof window !== "undefined" &&
        window.electronAPI?.isDesktop === true &&
        typeof window.electronAPI.openInNewTab === "function"
    );
  }, []);

  const openInNewTab = useCallback(async (path: string) => {
    try {
      await window.electronAPI?.openInNewTab?.(path);
      toast.success("Opened in new desktop tab");
      setOpen(false);
    } catch {
      toast.error("Could not open new tab");
    }
  }, []);

  if (!isElectron) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-orange-200/80 bg-orange-50 text-orange-900 text-[10px] font-black uppercase tracking-wide hover:bg-orange-100 transition-colors"
        title="Chrome-style desktop tabs"
      >
        <Layers size={14} />
        <span className="hidden sm:inline">Tabs</span>
      </button>
      {open && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 cursor-default"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 top-11 z-50 w-52 rounded-2xl border border-slate-200 bg-white shadow-xl p-2 flex flex-col gap-1">
            <button
              type="button"
              onClick={() => openInNewTab(pathname)}
              className="flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              <Plus size={14} className="text-orange-600" />
              New tab (this page)
            </button>
            <p className="text-[9px] font-bold uppercase text-slate-400 px-2 pt-1">
              Quick open
            </p>
            {QUICK_ROUTES.map((r) => (
              <button
                key={r.path}
                type="button"
                onClick={() => openInNewTab(r.path)}
                className="px-3 py-1.5 rounded-lg text-left text-xs font-semibold text-slate-600 hover:bg-orange-50 hover:text-orange-900"
              >
                {r.label}
              </button>
            ))}
            <p className="text-[9px] text-slate-400 px-2 pt-1 leading-snug">
              Tip: Ctrl+T in the app title bar adds a tab. Use + in the tab strip.
            </p>
          </div>
        </>
      )}
    </div>
  );
}