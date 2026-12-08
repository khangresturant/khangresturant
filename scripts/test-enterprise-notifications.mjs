/**
 * RBAC + routing unit checks for enterprise notifications (no DB required).
 */
import assert from "node:assert/strict";

function isLeaderNotificationRole(role) {
  const leaders = new Set(["superadmin", "manager", "admin", "owner"]);
  const normalized = String(role || "").trim().toLowerCase();
  return normalized.length > 0 && leaders.has(normalized);
}

function pickNotificationRecipientIds(leaderIds, actorUserId) {
  if (!leaderIds.length) return [];
  if (!actorUserId) return [...leaderIds];
  const withoutActor = leaderIds.filter((id) => id !== actorUserId);
  return withoutActor.length ? withoutActor : [...leaderIds];
}

function canReceiveLeaderNotifications({ role, isPlatformSuperAdmin }) {
  if (isPlatformSuperAdmin) return true;
  return isLeaderNotificationRole(role);
}

// ── Role matrix ──
assert.equal(isLeaderNotificationRole("superadmin"), true);
assert.equal(isLeaderNotificationRole("manager"), true);
assert.equal(isLeaderNotificationRole("admin"), true);
assert.equal(isLeaderNotificationRole("owner"), true);
assert.equal(isLeaderNotificationRole("salesman"), false);
assert.equal(isLeaderNotificationRole("staff"), false);
assert.equal(isLeaderNotificationRole("rider"), false);

assert.equal(canReceiveLeaderNotifications({ role: "salesman" }), false);
assert.equal(canReceiveLeaderNotifications({ role: "manager" }), true);
assert.equal(canReceiveLeaderNotifications({ role: "salesman", isPlatformSuperAdmin: true }), true);

// ── Recipient routing ──
assert.deepEqual(
  pickNotificationRecipientIds(["admin-a", "mgr-b"], "staff-x"),
  ["admin-a", "mgr-b"]
);
assert.deepEqual(
  pickNotificationRecipientIds(["admin-a", "mgr-b"], "admin-a"),
  ["mgr-b"]
);
assert.deepEqual(
  pickNotificationRecipientIds(["solo-admin"], "solo-admin"),
  ["solo-admin"]
);
assert.deepEqual(pickNotificationRecipientIds([], "x"), []);

const ALLOWED = new Set([
  "sale_edited",
  "sale_voided",
  "purchase_voided",
  "staff_permissions_changed",
  "staff_login",
  "stock_transfer",
  "product_updated",
]);
assert.equal(ALLOWED.has("sale_voided"), true);
assert.equal(ALLOWED.has("fake_event"), false);

console.log("✓ enterprise notification RBAC/routing tests passed");