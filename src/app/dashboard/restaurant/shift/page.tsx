"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { RESTAURANT_SHIFT_SYSTEM_ENABLED } from "@/lib/restaurant-register-shift";

/** Shift feature disabled — route kept only so old links redirect to POS. */
export default function RestaurantShiftHistoryPage() {
  const router = useRouter();

  useEffect(() => {
    if (!RESTAURANT_SHIFT_SYSTEM_ENABLED) {
      router.replace("/dashboard/restaurant/pos");
    }
  }, [router]);

  return (
    <div className="flex min-h-[40vh] items-center justify-center text-slate-500">
      <Loader2 className="h-8 w-8 animate-spin" />
    </div>
  );
}