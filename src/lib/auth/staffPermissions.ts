import type { StaffPermissions } from "@/lib/auth/resolveAccess";
import {
  buildPanelAccessMap,
  type AccessLevel,
  type PanelAccess,
  canUsePanel,
} from "@/lib/auth/rbac";

export type ResolvedStaffPermissions = {
  panels: Record<string, boolean>;
  panelAccess: Record<string, PanelAccess>;
  maxDiscountPercentage: number;
};

export function resolveStaffPermissions(
  raw: StaffPermissions | null | undefined,
  opts?: { superAdmin?: boolean }
): ResolvedStaffPermissions {
  const panelAccess = buildPanelAccessMap(raw?.panels, opts);
  const panels: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(panelAccess)) {
    panels[k] = v.read;
  }

  return {
    panels,
    panelAccess,
    maxDiscountPercentage: raw?.max_discount_percentage ?? 100,
  };
}

export function staffCan(
  resolved: ResolvedStaffPermissions,
  panel: string,
  level: AccessLevel
): boolean {
  return canUsePanel(resolved.panelAccess, panel, level);
}