"use client";

import React from "react";
import { usePanelAccess } from "@/hooks/usePanelAccess";
import type { AccessLevel } from "@/lib/auth/rbac";

type Props = {
  panel: string;
  level?: AccessLevel;
  children: React.ReactNode;
  fallback?: React.ReactNode;
  /** When set, disables children instead of hiding */
  mode?: "hide" | "disable";
};

export function AccessGate({
  panel,
  level = "read",
  children,
  fallback = null,
  mode = "hide",
}: Props) {
  const { can } = usePanelAccess();
  const allowed = can(panel, level);

  if (!allowed) {
    if (mode === "disable" && React.isValidElement(children)) {
      return React.cloneElement(children as React.ReactElement<{ disabled?: boolean }>, {
        disabled: true,
      });
    }
    return <>{fallback}</>;
  }
  return <>{children}</>;
}