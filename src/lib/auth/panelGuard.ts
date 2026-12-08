"use client";

import { toast } from "sonner";
import type { AccessLevel } from "@/lib/auth/rbac";

export function panelDeniedToast(panel: string, level: AccessLevel) {
  toast.error(`You do not have ${level} permission for this panel.`);
}

export function assertPanelAccess(
  allowed: boolean,
  panel: string,
  level: AccessLevel
): allowed is true {
  if (!allowed) panelDeniedToast(panel, level);
  return allowed;
}