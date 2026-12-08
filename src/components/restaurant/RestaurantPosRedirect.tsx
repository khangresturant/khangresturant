"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

/** Avoid loading restaurant POS via /dashboard/pos lazy chunk (causes stale chunk 404 + page drop). */
export function RestaurantPosRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const q = searchParams?.toString();
    router.replace(`/dashboard/restaurant/pos${q ? `?${q}` : ""}`);
  }, [router, searchParams]);

  return (
    <div className="flex h-[60vh] w-full flex-col items-center justify-center gap-3">
      <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
      <p className="text-sm font-medium text-slate-500">Opening Restaurant POS Desk…</p>
    </div>
  );
}