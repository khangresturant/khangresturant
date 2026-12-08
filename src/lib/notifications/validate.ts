import type {
  EmitEnterpriseNotificationInput,
  EnterpriseNotificationEventType,
  NotificationCategory,
} from "./types";

const ALLOWED_EVENTS = new Set<string>([
  "sale_created",
  "sale_edited",
  "sale_voided",
  "sale_restored",
  "purchase_created",
  "purchase_updated",
  "purchase_voided",
  "restaurant_bill_edited",
  "stock_critical",
  "staff_permissions_changed",
  "warehouse_ingredient_transfer",
  "warehouse_purchase_received",
  "restaurant_order_kot",
  "restaurant_order_settled",
  "staff_login",
  "stock_transfer",
  "product_updated",
  "product_created",
]);

const ALLOWED_CATEGORIES = new Set<string>([
  "sales",
  "purchase",
  "inventory",
  "restaurant",
  "staff",
  "security",
]);

export function validateEmitPayload(
  body: Partial<EmitEnterpriseNotificationInput>
): { ok: true; value: EmitEnterpriseNotificationInput } | { ok: false; error: string } {
  const shopId = String(body.shopId || "").trim();
  const eventType = String(body.eventType || "").trim() as EnterpriseNotificationEventType;
  const category = String(body.category || "").trim() as NotificationCategory;
  const title = String(body.title || "").trim();
  const message = String(body.message || "").trim();

  if (!shopId) return { ok: false, error: "shopId is required." };
  if (!ALLOWED_EVENTS.has(eventType)) return { ok: false, error: "Invalid eventType." };
  if (!ALLOWED_CATEGORIES.has(category)) return { ok: false, error: "Invalid category." };
  if (!title || title.length > 200) return { ok: false, error: "Invalid title." };
  if (!message || message.length > 2000) return { ok: false, error: "Invalid message." };

  return {
    ok: true,
    value: {
      shopId,
      eventType,
      category,
      title,
      message,
      actorUserId: body.actorUserId,
      actorName: body.actorName,
      severity: body.severity,
      entityTable: body.entityTable,
      entityId: body.entityId,
      metadata: body.metadata,
    },
  };
}