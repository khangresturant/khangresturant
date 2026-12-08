import type { EmitEnterpriseNotificationInput } from "./types";
import { formatLeaderEventTime } from "./format";

function shortId(id: string): string {
  return id.length > 8 ? id.slice(0, 8).toUpperCase() : id.toUpperCase();
}

export function buildSaleVoidedNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  invoiceId: string;
  invoiceNumber?: string | null;
  totalAmount?: number;
}): EmitEnterpriseNotificationInput {
  const label = params.invoiceNumber || `#${shortId(params.invoiceId)}`;
  const who = params.actorName ? ` by ${params.actorName}` : "";
  const amt =
    params.totalAmount != null
      ? ` Amount Rs ${Math.round(params.totalAmount).toLocaleString()}.`
      : "";
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "sale_voided",
    category: "sales",
    severity: "critical",
    title: "Sale voided / reversed",
    message: `Invoice ${label} was voided${who}. Stock and ledgers were reversed.${amt}`,
    entityTable: "invoices",
    entityId: params.invoiceId,
    metadata: { invoice_id: params.invoiceId, total_amount: params.totalAmount },
  };
}

export function buildSaleRestoredNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  invoiceId: string;
}): EmitEnterpriseNotificationInput {
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "sale_restored",
    category: "sales",
    severity: "warning",
    title: "Voided sale restored",
    message: `Invoice #${shortId(params.invoiceId)} was restored to active sales.`,
    entityTable: "invoices",
    entityId: params.invoiceId,
  };
}

export function buildSaleEditedNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  invoiceId: string;
  totalAmount?: number;
  isRestaurant?: boolean;
}): EmitEnterpriseNotificationInput {
  const who = params.actorName ? ` by ${params.actorName}` : "";
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: params.isRestaurant ? "restaurant_bill_edited" : "sale_edited",
    category: params.isRestaurant ? "restaurant" : "sales",
    severity: "warning",
    title: params.isRestaurant ? "Restaurant bill edited" : "POS sale edited",
    message: `Bill #${shortId(params.invoiceId)} was modified${who}.${
      params.totalAmount != null
        ? ` New total Rs ${Math.round(params.totalAmount).toLocaleString()}.`
        : ""
    }`,
    entityTable: "invoices",
    entityId: params.invoiceId,
    metadata: { total_amount: params.totalAmount, restaurant: !!params.isRestaurant },
  };
}

export function buildSaleCreatedNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  invoiceId: string;
  totalAmount?: number;
}): EmitEnterpriseNotificationInput {
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "sale_created",
    category: "sales",
    severity: "info",
    title: "POS sale completed",
    message: `New sale #${shortId(params.invoiceId)} posted${
      params.totalAmount != null
        ? ` for Rs ${Math.round(params.totalAmount).toLocaleString()}.`
        : "."
    }`,
    entityTable: "invoices",
    entityId: params.invoiceId,
    metadata: { total_amount: params.totalAmount },
  };
}

export function buildPurchaseCreatedNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  purchaseId: string;
  totalAmount?: number;
  itemsCount?: number;
}): EmitEnterpriseNotificationInput {
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "purchase_created",
    category: "purchase",
    severity: "info",
    title: "Purchase / stock-in received",
    message: `Purchase #${shortId(params.purchaseId)} recorded — stock increased${
      params.itemsCount != null ? ` (${params.itemsCount} lines)` : ""
    }${
      params.totalAmount != null
        ? `, Rs ${Math.round(params.totalAmount).toLocaleString()}.`
        : "."
    }`,
    entityTable: "purchase_orders",
    entityId: params.purchaseId,
    metadata: { total_amount: params.totalAmount, items_count: params.itemsCount },
  };
}

export function buildPurchaseUpdatedNotification(
  params: Omit<Parameters<typeof buildPurchaseCreatedNotification>[0], never>
): EmitEnterpriseNotificationInput {
  const base = buildPurchaseCreatedNotification(params);
  return {
    ...base,
    eventType: "purchase_updated",
    severity: "warning",
    title: "Purchase bill edited",
    message: `Purchase #${shortId(params.purchaseId)} was updated — stock and costs recalculated.`,
  };
}

export function buildStaffPermissionsNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  targetUserId: string;
  targetName?: string | null;
}): EmitEnterpriseNotificationInput {
  const target = params.targetName || shortId(params.targetUserId);
  const who = params.actorName ? ` by ${params.actorName}` : "";
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "staff_permissions_changed",
    category: "staff",
    severity: "warning",
    title: "Staff RBAC updated",
    message: `Panel permissions for ${target} were changed${who}.`,
    entityTable: "user_profiles",
    entityId: params.targetUserId,
  };
}

export function buildWarehouseIngredientTransferNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  productId: string;
  productName?: string | null;
  quantity: number;
  fromLabel: string;
  toLabel: string;
  direction: "godown_to_kitchen" | "kitchen_to_godown";
}): EmitEnterpriseNotificationInput {
  const item = params.productName || `#${shortId(params.productId)}`;
  const who = params.actorName ? ` by ${params.actorName}` : "";
  const verb =
    params.direction === "godown_to_kitchen"
      ? "Godown → kitchen"
      : "Kitchen → godown";
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "warehouse_ingredient_transfer",
    category: "inventory",
    severity: "info",
    title: "Ingredient warehouse transfer",
    message: `${verb}: ${params.quantity} unit(s) of ${item} moved from "${params.fromLabel}" to "${params.toLabel}"${who}.`,
    entityTable: "warehouses",
    entityId: params.productId,
    metadata: {
      product_id: params.productId,
      quantity: params.quantity,
      direction: params.direction,
      from_label: params.fromLabel,
      to_label: params.toLabel,
    },
  };
}

export function buildWarehousePurchaseReceivedNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  purchaseId: string;
  warehouseName: string;
  itemsCount?: number;
  totalAmount?: number;
}): EmitEnterpriseNotificationInput {
  const who = params.actorName ? ` by ${params.actorName}` : "";
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "warehouse_purchase_received",
    category: "inventory",
    severity: "info",
    title: "Purchase received into warehouse",
    message: `Purchase #${shortId(params.purchaseId)} stocked into "${params.warehouseName}"${who}${
      params.itemsCount != null ? ` (${params.itemsCount} lines)` : ""
    }${
      params.totalAmount != null
        ? `, Rs ${Math.round(params.totalAmount).toLocaleString()}.`
        : "."
    }`,
    entityTable: "purchase_orders",
    entityId: params.purchaseId,
    metadata: {
      warehouse_name: params.warehouseName,
      total_amount: params.totalAmount,
      items_count: params.itemsCount,
    },
  };
}

export function buildRestaurantOrderKotNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  invoiceId: string;
  orderNumber?: string | null;
  serviceType?: string | null;
  tableName?: string | null;
  itemCount?: number;
  totalAmount?: number;
  isAmendment?: boolean;
}): EmitEnterpriseNotificationInput {
  const label = params.orderNumber || `#${shortId(params.invoiceId)}`;
  const place = params.tableName
    ? ` table ${params.tableName}`
    : params.serviceType
      ? ` (${params.serviceType})`
      : "";
  const who = params.actorName ? ` by ${params.actorName}` : "";
  const items =
    params.itemCount != null ? ` · ${params.itemCount} line(s)` : "";
  const amt =
    params.totalAmount != null
      ? ` · Rs ${Math.round(params.totalAmount).toLocaleString()}`
      : "";
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "restaurant_order_kot",
    category: "restaurant",
    severity: params.isAmendment ? "warning" : "info",
    title: params.isAmendment ? "Restaurant KOT amendment" : "New restaurant KOT",
    message: `Order ${label}${place} sent to kitchen${who}${items}${amt}.`,
    entityTable: "invoices",
    entityId: params.invoiceId,
    metadata: {
      order_number: params.orderNumber,
      service_type: params.serviceType,
      table_name: params.tableName,
      total_amount: params.totalAmount,
      amendment: !!params.isAmendment,
    },
  };
}

export function buildRestaurantOrderSettledNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  invoiceId: string;
  orderNumber?: string | null;
  totalAmount?: number;
  paymentMode?: string | null;
  tableName?: string | null;
}): EmitEnterpriseNotificationInput {
  const label = params.orderNumber || `#${shortId(params.invoiceId)}`;
  const who = params.actorName ? ` by ${params.actorName}` : "";
  const place = params.tableName ? ` (${params.tableName})` : "";
  const pay = params.paymentMode ? ` via ${params.paymentMode}` : "";
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "restaurant_order_settled",
    category: "restaurant",
    severity: "info",
    title: "Restaurant bill settled",
    message: `Order ${label}${place} paid and settled${who}${pay}${
      params.totalAmount != null
        ? ` · Rs ${Math.round(params.totalAmount).toLocaleString()}`
        : "."
    }`,
    entityTable: "invoices",
    entityId: params.invoiceId,
    metadata: {
      order_number: params.orderNumber,
      total_amount: params.totalAmount,
      payment_mode: params.paymentMode,
    },
  };
}

export function buildStaffLoginNotification(params: {
  shopId: string;
  actorUserId: string;
  actorName?: string | null;
  email?: string | null;
  role?: string | null;
  loggedInAt?: Date | string;
}): EmitEnterpriseNotificationInput {
  const who = params.actorName || params.email || "Staff";
  const role = params.role ? ` (${params.role})` : "";
  const at = formatLeaderEventTime(params.loggedInAt ?? new Date());
  const iso =
    params.loggedInAt != null
      ? typeof params.loggedInAt === "string"
        ? params.loggedInAt
        : params.loggedInAt.toISOString()
      : new Date().toISOString();
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "staff_login",
    category: "security",
    severity: "info",
    title: "Staff signed in",
    message: `${who}${role} signed in at ${at}.`,
    entityTable: "user_profiles",
    entityId: params.actorUserId,
    metadata: { email: params.email, role: params.role, logged_in_at: iso },
  };
}

export function buildWarehouseStockTransferNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  productId: string;
  productName?: string | null;
  quantity: number;
  fromLabel: string;
  toLabel: string;
}): EmitEnterpriseNotificationInput {
  const item = params.productName || `#${shortId(params.productId)}`;
  const who = params.actorName ? ` by ${params.actorName}` : "";
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "stock_transfer",
    category: "inventory",
    severity: "warning",
    title: "Stock transfer",
    message: `${params.quantity} unit(s) of ${item} moved from "${params.fromLabel}" to "${params.toLabel}"${who}.`,
    entityTable: "products",
    entityId: params.productId,
    metadata: {
      quantity: params.quantity,
      from_label: params.fromLabel,
      to_label: params.toLabel,
    },
  };
}

export function buildInterBranchStockTransferNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  transferRef: string;
  sourceShopName: string;
  destinationShopName: string;
  totalUnits: number;
  itemsCount: number;
  direction: "outbound" | "inbound";
}): EmitEnterpriseNotificationInput {
  const who = params.actorName ? ` by ${params.actorName}` : "";
  const peer =
    params.direction === "outbound"
      ? `to branch "${params.destinationShopName}"`
      : `from branch "${params.sourceShopName}"`;
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "stock_transfer",
    category: "inventory",
    severity: "warning",
    title: "Inter-branch stock transfer",
    message: `Transfer ${params.transferRef}: ${params.totalUnits} unit(s) across ${params.itemsCount} product(s) ${peer}${who}.`,
    entityTable: "products",
    metadata: {
      transfer_ref: params.transferRef,
      source_shop_name: params.sourceShopName,
      destination_shop_name: params.destinationShopName,
      direction: params.direction,
      total_units: params.totalUnits,
      items_count: params.itemsCount,
    },
  };
}

export function buildProductUpdatedNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  productId: string;
  productName: string;
}): EmitEnterpriseNotificationInput {
  const who = params.actorName ? ` by ${params.actorName}` : "";
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "product_updated",
    category: "inventory",
    severity: "warning",
    title: "Product / stock record edited",
    message: `Catalog item "${params.productName}" was updated${who}. Prices, stock, or attributes may have changed.`,
    entityTable: "products",
    entityId: params.productId,
    metadata: { product_name: params.productName },
  };
}

export function buildProductCreatedNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  productId: string;
  productName: string;
}): EmitEnterpriseNotificationInput {
  const who = params.actorName ? ` by ${params.actorName}` : "";
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "product_created",
    category: "inventory",
    severity: "info",
    title: "New product added",
    message: `New catalog item "${params.productName}" was created${who}.`,
    entityTable: "products",
    entityId: params.productId,
    metadata: { product_name: params.productName },
  };
}

export function buildPurchaseVoidedNotification(params: {
  shopId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  purchaseId: string;
}): EmitEnterpriseNotificationInput {
  const who = params.actorName ? ` by ${params.actorName}` : "";
  return {
    shopId: params.shopId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    eventType: "purchase_voided",
    category: "purchase",
    severity: "critical",
    title: "Purchase voided",
    message: `Purchase #${shortId(params.purchaseId)} was voided${who}. Stock was reversed.`,
    entityTable: "purchase_orders",
    entityId: params.purchaseId,
  };
}