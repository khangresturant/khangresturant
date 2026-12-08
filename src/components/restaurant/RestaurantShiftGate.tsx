"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRestaurantShift } from "@/components/restaurant/RestaurantShiftContext";
import {
  RESTAURANT_SHIFT_SYSTEM_ENABLED,
  restaurantShiftClosedMessage,
  restaurantShiftRequiredMessage,
} from "@/lib/restaurant-register-shift";

type Desk = "pos" | "billing";

export function RestaurantShiftGate({
  children,
  desk,
  language = "en",
}: {
  children: React.ReactNode;
  desk: Desk;
  language?: "en" | "ur";
}) {
  if (!RESTAURANT_SHIFT_SYSTEM_ENABLED) {
    return <>{children}</>;
  }

  const isEn = language === "en";
  const router = useRouter();
  const { session, sessionId, loading } = useRestaurantShift();
  const hadOpenShiftRef = useRef(false);

  useEffect(() => {
    if (sessionId) {
      hadOpenShiftRef.current = true;
      return;
    }
    if (!loading && hadOpenShiftRef.current) {
      hadOpenShiftRef.current = false;
      toast.error(restaurantShiftClosedMessage(isEn));
      router.replace("/dashboard/restaurant/shift");
    }
  }, [sessionId, loading, isEn, router]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-100 min-h-[240px]">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  if (!session) {
    const title =
      desk === "pos"
        ? isEn
          ? "POS locked — no open shift"
          : "POS بند — شفٹ نہیں"
        : isEn
          ? "Billing Desk locked — no open shift"
          : "بلنگ بند — شفٹ نہیں";

    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-slate-100 p-6 text-center min-h-[320px]">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-8 max-w-md w-full space-y-4">
          <div className="mx-auto w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center">
            <Lock className="text-amber-700" size={22} />
          </div>
          <h2 className="text-base font-black text-slate-900">{title}</h2>
          <p className="text-sm text-slate-600 font-medium leading-relaxed">
            {restaurantShiftRequiredMessage(isEn)}
          </p>
          <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
            <Clock size={12} />
            {isEn
              ? "Kitchen KOT / KDS can still run — only billing & new orders need a shift."
              : "KOT/KDS چل سکتے ہیں — نئے آرڈر و بلنگ کے لیے شفٹ ضروری۔"}
          </p>
          <Link href="/dashboard/restaurant/shift">
            <Button className="w-full font-bold mt-2">
              {isEn ? "Shift & history" : "شفٹ و تاریخ"}
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

/** Action guard when shift bar is bypassed (e.g. stale tab). */
export function requireOpenRestaurantShift(
  sessionId: string | null,
  isEn: boolean
): boolean {
  if (!RESTAURANT_SHIFT_SYSTEM_ENABLED) return true;
  if (sessionId) return true;
  toast.error(restaurantShiftRequiredMessage(isEn));
  return false;
}