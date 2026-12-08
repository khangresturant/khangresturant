"use client";

import React from "react";
import { usePathname } from "next/navigation";
import {
  UtensilsCrossed,
  Receipt,
  Coffee,
  ChefHat,
  ClipboardList,
  Tag,
  LayoutGrid,
} from "lucide-react";
import { RestaurantShiftBar } from "@/components/restaurant/RestaurantShiftBar";
import { useRestaurantShift } from "@/components/restaurant/RestaurantShiftContext";
import {
  RESTAURANT_SHIFT_SYSTEM_ENABLED,
  restaurantShiftRequiredMessage,
} from "@/lib/restaurant-register-shift";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export type RestaurantDeskModuleId =
  | "pos"
  | "billing"
  | "tables"
  | "kot"
  | "kds"
  | "orders"
  | "deals"
  | "shift";

const MODULES: {
  id: RestaurantDeskModuleId;
  path: string;
  labelEn: string;
  labelUr: string;
  icon: React.ReactNode;
  match: (pathname: string) => boolean;
}[] = [
  {
    id: "pos",
    path: "/dashboard/restaurant/pos",
    labelEn: "POS Desk",
    labelUr: "POS ڈیسک",
    icon: <UtensilsCrossed size={13} />,
    match: (p) => p === "/dashboard/restaurant/pos",
  },
  {
    id: "billing",
    path: "/dashboard/restaurant/billing-desk",
    labelEn: "Billing Desk",
    labelUr: "بلنگ ڈیسک",
    icon: <Receipt size={13} />,
    match: (p) =>
      p.startsWith("/dashboard/restaurant/billing-desk") ||
      p.startsWith("/dashboard/restaurant/active-bills"),
  },
  {
    id: "tables",
    path: "/dashboard/restaurant/tables",
    labelEn: "Tables",
    labelUr: "میزیں",
    icon: <Coffee size={13} />,
    match: (p) => p.startsWith("/dashboard/restaurant/tables"),
  },
  {
    id: "kot",
    path: "/dashboard/restaurant/kot",
    labelEn: "KOT Queue",
    labelUr: "KOT",
    icon: <ChefHat size={13} />,
    match: (p) => p.startsWith("/dashboard/restaurant/kot"),
  },
  {
    id: "kds",
    path: "/dashboard/restaurant/kds",
    labelEn: "Kitchen KDS",
    labelUr: "کچن KDS",
    icon: <LayoutGrid size={13} />,
    match: (p) => p.startsWith("/dashboard/restaurant/kds"),
  },
  {
    id: "orders",
    path: "/dashboard/restaurant/orders",
    labelEn: "Order History",
    labelUr: "آرڈر ہسٹری",
    icon: <ClipboardList size={13} />,
    match: (p) => p.startsWith("/dashboard/restaurant/orders"),
  },
  {
    id: "deals",
    path: "/dashboard/restaurant/deals",
    labelEn: "Deals",
    labelUr: "ڈیلز",
    icon: <Tag size={13} />,
    match: (p) => p.startsWith("/dashboard/restaurant/deals"),
  },
  // Shift module disabled — see RESTAURANT_SHIFT_SYSTEM_ENABLED
  // {
  //   id: "shift",
  //   path: "/dashboard/restaurant/shift",
  //   labelEn: "Shift",
  //   labelUr: "شفٹ",
  //   icon: <Clock size={13} />,
  //   match: (p) => p.startsWith("/dashboard/restaurant/shift"),
  // },
];

interface RestaurantDeskModuleTabsProps {
  language?: "en" | "ur";
  /** Highlight even when pathname is alias (e.g. active-bills → billing). */
  emphasize?: RestaurantDeskModuleId;
  className?: string;
}

/** POSRESTURANT-style top module tabs — open panels like desktop POS tabs. */
export function RestaurantDeskModuleTabs({
  language = "en",
  emphasize,
  className,
}: RestaurantDeskModuleTabsProps) {
  const pathname = usePathname() || "";
  const shiftOn = RESTAURANT_SHIFT_SYSTEM_ENABLED;
  const { sessionId, loading: shiftLoading } = useRestaurantShift();
  const isEn = language === "en";
  const modules = MODULES;

  return (
    <div className={cn("shrink-0 bg-zinc-950", className)}>
      <div
        className={cn(
          "border-b border-zinc-800/80 px-2 py-1.5 overflow-x-auto no-scrollbar"
        )}
      >
      <div className="flex items-center gap-1 min-w-max">
        {modules.map((mod) => {
          const active =
            mod.match(pathname) || (emphasize != null && mod.id === emphasize);
          const label = language === "ur" ? mod.labelUr : mod.labelEn;
          return (
            <a
              key={mod.id}
              href={mod.path}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                if (
                  shiftOn &&
                  !shiftLoading &&
                  !sessionId &&
                  (mod.id === "pos" || mod.id === "billing")
                ) {
                  e.preventDefault();
                  toast.error(restaurantShiftRequiredMessage(isEn));
                  return;
                }
                e.preventDefault();
                window.location.assign(mod.path);
              }}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all border shrink-0",
                active
                  ? "bg-white text-zinc-900 border-blue-500 shadow-sm ring-1 ring-blue-400/40"
                  : "bg-zinc-900/80 text-zinc-300 border-zinc-800 hover:bg-zinc-800 hover:text-white"
              )}
              title={label}
            >
              <span className={active ? "text-blue-600" : "text-zinc-400"}>{mod.icon}</span>
              <span className="whitespace-nowrap">{label}</span>
            </a>
          );
        })}
      </div>
      </div>
      {shiftOn ? <RestaurantShiftBar /> : null}
    </div>
  );
}