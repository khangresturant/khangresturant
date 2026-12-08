/** Enterprise in-app notification channel (RBAC leaders: superadmin + manager). */

export type NotificationSeverity = "info" | "warning" | "critical";

export type NotificationCategory =
  | "sales"
  | "purchase"
  | "inventory"
  | "restaurant"
  | "staff"
  | "security";

export const LEADER_NOTIFICATION_ROLES = new Set([
  "superadmin",
  "manager",
  "admin",
  "owner",
]);

export type EnterpriseNotificationEventType =
  | "sale_created"
  | "sale_edited"
  | "sale_voided"
  | "sale_restored"
  | "purchase_created"
  | "purchase_updated"
  | "purchase_voided"
  | "restaurant_bill_edited"
  | "stock_critical"
  | "staff_permissions_changed"
  | "warehouse_ingredient_transfer"
  | "warehouse_purchase_received"
  | "restaurant_order_kot"
  | "restaurant_order_settled"
  | "staff_login"
  | "stock_transfer"
  | "product_updated"
  | "product_created";

export type EmitEnterpriseNotificationInput = {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  eventType: EnterpriseNotificationEventType;
  category: NotificationCategory;
  severity?: NotificationSeverity;
  title: string;
  message: string;
  entityTable?: string | null;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
};

export type ShopNotificationRow = {
  id: string;
  shop_id: string;
  recipient_user_id: string;
  actor_user_id: string | null;
  event_type: string;
  category: string;
  severity: string;
  title: string;
  message: string;
  entity_table: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
};