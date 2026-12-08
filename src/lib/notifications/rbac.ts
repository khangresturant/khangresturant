import { LEADER_NOTIFICATION_ROLES } from "./types";

/** Leaders who receive enterprise transaction alerts (admins / owners). */
export function isLeaderNotificationRole(role: string | null | undefined): boolean {
  const normalized = String(role || "").trim().toLowerCase();
  if (!normalized) return false;
  return LEADER_NOTIFICATION_ROLES.has(normalized);
}

/** UI + API: only leaders fetch the transaction notification feed. */
export function canReceiveLeaderNotifications(opts: {
  role?: string | null;
  isPlatformSuperAdmin?: boolean;
}): boolean {
  if (opts.isPlatformSuperAdmin) return true;
  return isLeaderNotificationRole(opts.role);
}