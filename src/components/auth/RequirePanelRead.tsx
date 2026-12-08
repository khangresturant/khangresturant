"use client";

import React from "react";
import Link from "next/link";
import { usePanelAccess } from "@/hooks/usePanelAccess";

export function RequirePanelRead({
  panel,
  children,
}: {
  panel: string;
  children: React.ReactNode;
}) {
  const { canRead, superAdmin } = usePanelAccess();

  if (superAdmin || canRead(panel)) {
    return <>{children}</>;
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] p-8 text-center">
      <h2 className="text-lg font-bold text-slate-900 mb-2">Access denied</h2>
      <p className="text-sm text-slate-600 mb-4 max-w-md">
        Your account does not have <strong>read</strong> permission for this panel.
      </p>
      <Link
        href="/dashboard"
        className="px-4 py-2 bg-slate-900 text-white text-sm font-semibold rounded-lg"
      >
        Back to dashboard
      </Link>
    </div>
  );
}

export function countPanelsWithRead(
  panels: Record<string, boolean | { read?: boolean } | undefined>
): number {
  return Object.values(panels).filter((v) => {
    if (v === true) return true;
    if (v && typeof v === "object") return !!v.read;
    return false;
  }).length;
}