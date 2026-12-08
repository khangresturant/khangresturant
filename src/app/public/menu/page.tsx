"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PublicQrMenuViewer } from "@/components/restaurant/PublicQrMenuViewer";
import { Loader2 } from "lucide-react";

function PublicMenuInner() {
  const params = useSearchParams();
  const shopId = params.get("shop")?.trim() || undefined;

  return <PublicQrMenuViewer shopId={shopId} />;
}

export default function PublicQrMenuPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="animate-spin text-orange-600" />
        </div>
      }
    >
      <PublicMenuInner />
    </Suspense>
  );
}