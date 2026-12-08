"use client";

import { useMemo, useCallback } from "react";
import { useShop } from "@/context/ShopContext";
import type { AccessLevel } from "@/lib/auth/rbac";
import { isSuperAdmin } from "@/lib/auth/roles";

export function usePanelAccess() {
  const { permissions, userRole } = useShop();
  const panelAccess = permissions?.panelAccess as
    | Record<string, { read: boolean; write: boolean; edit: boolean; delete: boolean }>
    | undefined;

  const superAdmin = useMemo(
    () => isSuperAdmin({ role: userRole }),
    [userRole]
  );

  const can = useCallback(
    (panel: string, level: AccessLevel = "read") => {
      if (superAdmin) return true;
      const pa = panelAccess?.[panel];
      if (!pa) return false;
      return !!pa[level];
    },
    [panelAccess, permissions?.panels, superAdmin]
  );

  return {
    canRead: (panel: string) => can(panel, "read"),
    canWrite: (panel: string) => can(panel, "write"),
    canEdit: (panel: string) => can(panel, "edit"),
    canDelete: (panel: string) => can(panel, "delete"),
    can,
    superAdmin,
  };
}