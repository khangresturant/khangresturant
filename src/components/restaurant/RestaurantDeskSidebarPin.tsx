"use client";

import React, { useEffect, useState } from "react";
import { Pin, PinOff } from "lucide-react";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "billing_desk_sidebar_pinned";
export const BILLING_DESK_SIDEBAR_PIN_EVENT = "billing-desk-sidebar-pin";

export function readBillingDeskSidebarPinned(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(STORAGE_KEY) === "true";
}

export function setBillingDeskSidebarPinned(pinned: boolean) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, pinned ? "true" : "false");
  window.dispatchEvent(
    new CustomEvent(BILLING_DESK_SIDEBAR_PIN_EVENT, { detail: { pinned } })
  );
}

/** Pin/unpin main dashboard sidebar while on Billing Desk (POS focus mode). */
export function RestaurantDeskSidebarPin({ language = "en" }: { language?: "en" | "ur" }) {
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    setPinned(readBillingDeskSidebarPinned());
    const onPin = (e: Event) => {
      const detail = (e as CustomEvent<{ pinned?: boolean }>).detail;
      if (typeof detail?.pinned === "boolean") setPinned(detail.pinned);
    };
    window.addEventListener(BILLING_DESK_SIDEBAR_PIN_EVENT, onPin);
    return () => window.removeEventListener(BILLING_DESK_SIDEBAR_PIN_EVENT, onPin);
  }, []);

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="text-zinc-300 hover:text-white h-7 text-[10px] gap-1"
      onClick={() => {
        const next = !pinned;
        setPinned(next);
        setBillingDeskSidebarPinned(next);
      }}
      title={
        language === "en"
          ? pinned
            ? "Sidebar pinned — click to auto-hide"
            : "Sidebar hidden — click to pin menu"
          : pinned
            ? "مینو پن — چھپائیں"
            : "مینو پن کریں"
      }
    >
      {pinned ? <PinOff size={12} /> : <Pin size={12} />}
      {language === "en" ? (pinned ? "Unpin menu" : "Pin menu") : pinned ? "ان پن" : "پن مینو"}
    </Button>
  );
}