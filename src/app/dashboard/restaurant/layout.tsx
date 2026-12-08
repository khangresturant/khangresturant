"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { panelForDashboardPath } from "@/lib/auth/rbac";
import { RequirePanelRead } from "@/components/auth/RequirePanelRead";
import { RestaurantShiftProvider } from "@/components/restaurant/RestaurantShiftContext";

export default function RestaurantDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const path = usePathname() || "";
  const panel = panelForDashboardPath(path) || "restaurant_pos";
  return (
    <RequirePanelRead panel={panel}>
      <RestaurantShiftProvider>{children}</RestaurantShiftProvider>
    </RequirePanelRead>
  );
}