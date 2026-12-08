/**
 * Shop RBAC: per-panel read / write / edit / delete (independent toggles per user).
 * Stored in user_profiles.permissions.panels as boolean (legacy) or { read, write, edit, delete }.
 */

export type AccessLevel = "read" | "write" | "edit" | "delete";

export type PanelAccess = {
  read: boolean;
  write: boolean;
  edit: boolean;
  delete: boolean;
};

export type PanelCatalogEntry = {
  key: string;
  label: string;
  group: "core" | "restaurant" | "admin" | "reports";
};

/** All assignable dashboard panels (sidebar + restaurant module). */
export const PANEL_CATALOG: PanelCatalogEntry[] = [
  { key: "dashboard", label: "Overview Dashboard", group: "core" },
  { key: "pos", label: "Retail POS / Cashier", group: "core" },
  { key: "sales", label: "Sales & Ledger", group: "core" },
  { key: "products", label: "Products & Stocking", group: "core" },
  { key: "categories", label: "Categories", group: "core" },
  { key: "brands", label: "Brands", group: "core" },
  { key: "units", label: "Units & Packings", group: "core" },
  { key: "purchase", label: "Purchase / Stock-In", group: "core" },
  { key: "returns", label: "Returns & Adjustments", group: "core" },
  { key: "expenses", label: "Expenses", group: "core" },
  { key: "khata", label: "Khata (Ledger)", group: "core" },
  { key: "registers", label: "Register Ledger", group: "core" },
  { key: "accounts", label: "Accounts Ledger", group: "core" },
  { key: "reports", label: "Reports", group: "reports" },
  { key: "restaurant_pos", label: "Restaurant POS", group: "restaurant" },
  { key: "restaurant_active_bills", label: "Active Bills / Billing Desk", group: "restaurant" },
  { key: "restaurant_orders", label: "Order History", group: "restaurant" },
  { key: "restaurant_kot", label: "Kitchen Order Tickets (KOT)", group: "restaurant" },
  { key: "restaurant_kds", label: "Kitchen Display (KDS)", group: "restaurant" },
  { key: "restaurant_menu", label: "Menu Management", group: "restaurant" },
  { key: "restaurant_tables", label: "Tables & Floor", group: "restaurant" },
  { key: "restaurant_deals", label: "Deals & Combos", group: "restaurant" },
  { key: "restaurant_modifiers", label: "Modifiers", group: "restaurant" },
  { key: "restaurant_recipes", label: "Recipes & Costing", group: "restaurant" },
  { key: "restaurant_stations", label: "Kitchen Stations", group: "restaurant" },
  { key: "restaurant_riders", label: "Delivery Riders", group: "restaurant" },
  { key: "restaurant_reports", label: "Restaurant Reports", group: "restaurant" },
  { key: "staff", label: "Staff & Users", group: "admin" },
  { key: "backup", label: "Backups", group: "admin" },
  { key: "settings", label: "Settings", group: "admin" },
];

export const DEFAULT_PANEL_ACCESS: PanelAccess = {
  read: false,
  write: false,
  edit: false,
  delete: false,
};

/** Suggested template only — admin toggles every box per user in Staff. */
export const DEFAULT_STAFF_PANEL_PRESETS: Record<string, PanelAccess> = {
  dashboard: { read: true, write: false, edit: false, delete: false },
  pos: { read: true, write: true, edit: false, delete: false },
  sales: { read: true, write: false, edit: false, delete: false },
  registers: { read: true, write: false, edit: false, delete: false },
  purchase: { read: false, write: false, edit: false, delete: false },
  products: { read: true, write: false, edit: false, delete: false },
  categories: { read: false, write: false, edit: false, delete: false },
  brands: { read: false, write: false, edit: false, delete: false },
  units: { read: false, write: false, edit: false, delete: false },
  khata: { read: false, write: false, edit: false, delete: false },
  returns: { read: false, write: false, edit: false, delete: false },
  expenses: { read: false, write: false, edit: false, delete: false },
  accounts: { read: false, write: false, edit: false, delete: false },
  reports: { read: false, write: false, edit: false, delete: false },
  restaurant_pos: { read: true, write: true, edit: false, delete: false },
  restaurant_active_bills: { read: true, write: false, edit: false, delete: false },
  restaurant_orders: { read: true, write: false, edit: false, delete: false },
  restaurant_kot: { read: true, write: true, edit: false, delete: false },
  restaurant_kds: { read: true, write: true, edit: false, delete: false },
  restaurant_menu: { read: false, write: false, edit: false, delete: false },
  restaurant_tables: { read: true, write: false, edit: false, delete: false },
  restaurant_deals: { read: false, write: false, edit: false, delete: false },
  restaurant_modifiers: { read: false, write: false, edit: false, delete: false },
  restaurant_recipes: { read: false, write: false, edit: false, delete: false },
  restaurant_stations: { read: false, write: false, edit: false, delete: false },
  restaurant_riders: { read: false, write: false, edit: false, delete: false },
  restaurant_reports: { read: false, write: false, edit: false, delete: false },
  staff: { read: false, write: false, edit: false, delete: false },
  backup: { read: false, write: false, edit: false, delete: false },
  settings: { read: false, write: false, edit: false, delete: false },
};

export const SUPERADMIN_PANEL_ACCESS: PanelAccess = {
  read: true,
  write: true,
  edit: true,
  delete: true,
};

type StoredPanelRaw = boolean | (Partial<PanelAccess> & { build?: boolean }) | null | undefined;

/** Legacy boolean `true` → full; object maps legacy `build` → `edit`. */
export function normalizePanelAccess(
  raw: StoredPanelRaw,
  fallback: PanelAccess = DEFAULT_PANEL_ACCESS
): PanelAccess {
  if (raw === true) {
    return { read: true, write: true, edit: true, delete: true };
  }
  if (raw === false) return { ...DEFAULT_PANEL_ACCESS };
  if (raw && typeof raw === "object" && "read" in raw) {
    const edit =
      raw.edit !== undefined ? !!raw.edit : raw.build !== undefined ? !!raw.build : false;
    return {
      read: !!raw.read,
      write: !!raw.write,
      edit,
      delete: !!raw.delete,
    };
  }
  return { ...fallback };
}

export function hasPanelLevel(access: PanelAccess, level: AccessLevel): boolean {
  return !!access[level];
}

export function canUsePanel(
  panelAccess: Record<string, PanelAccess>,
  panel: string,
  level: AccessLevel
): boolean {
  const pa = panelAccess[panel];
  if (!pa) return false;
  return hasPanelLevel(pa, level);
}

/** Build stored matrix — each panel key is independent (no cross-panel inheritance). */
export function buildPanelAccessMap(
  staffPanels: Record<string, StoredPanelRaw> | undefined,
  opts?: { superAdmin?: boolean }
): Record<string, PanelAccess> {
  if (opts?.superAdmin) {
    const all: Record<string, PanelAccess> = {};
    for (const p of PANEL_CATALOG) {
      all[p.key] = { ...SUPERADMIN_PANEL_ACCESS };
    }
    return all;
  }
  const map: Record<string, PanelAccess> = {};
  const hasStored =
    !!staffPanels && Object.keys(staffPanels).length > 0;
  for (const p of PANEL_CATALOG) {
    const preset = DEFAULT_STAFF_PANEL_PRESETS[p.key] ?? DEFAULT_PANEL_ACCESS;
    const raw = staffPanels?.[p.key];
    map[p.key] =
      raw !== undefined && raw !== null
        ? normalizePanelAccess(raw, DEFAULT_PANEL_ACCESS)
        : hasStored
          ? { ...DEFAULT_PANEL_ACCESS }
          : { ...preset };
  }
  for (const [k, v] of Object.entries(staffPanels || {})) {
    if (!(k in map) && v !== undefined && v !== null) {
      map[k] = normalizePanelAccess(v, DEFAULT_PANEL_ACCESS);
    }
  }
  return map;
}

export function panelAccessToLegacyReadFlags(
  panelAccess: Record<string, PanelAccess>
): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(panelAccess)) {
    out[k] = v.read;
  }
  return out;
}

const PATH_RULES: { prefix: string; panel: string }[] = [
  { prefix: "/dashboard/restaurant/warehouse", panel: "purchase" },
  { prefix: "/dashboard/restaurant/pos", panel: "restaurant_pos" },
  { prefix: "/dashboard/restaurant/billing-desk", panel: "restaurant_active_bills" },
  { prefix: "/dashboard/restaurant/active-bills", panel: "restaurant_active_bills" },
  { prefix: "/dashboard/restaurant/orders", panel: "restaurant_orders" },
  { prefix: "/dashboard/restaurant/kot", panel: "restaurant_kot" },
  { prefix: "/dashboard/restaurant/kds", panel: "restaurant_kds" },
  { prefix: "/dashboard/restaurant/menu", panel: "restaurant_menu" },
  { prefix: "/dashboard/restaurant/tables", panel: "restaurant_tables" },
  { prefix: "/dashboard/restaurant/deals", panel: "restaurant_deals" },
  { prefix: "/dashboard/restaurant/modifiers", panel: "restaurant_modifiers" },
  { prefix: "/dashboard/restaurant/recipes", panel: "restaurant_menu" },
  { prefix: "/dashboard/restaurant/stations", panel: "restaurant_stations" },
  { prefix: "/dashboard/restaurant/riders", panel: "restaurant_riders" },
  { prefix: "/dashboard/restaurant/reports", panel: "restaurant_reports" },
  { prefix: "/dashboard/restaurant/shift", panel: "restaurant_pos" },
  { prefix: "/dashboard/restaurant/waiter", panel: "restaurant_pos" },
  { prefix: "/dashboard/restaurant/reservations", panel: "restaurant_tables" },
  { prefix: "/dashboard/restaurant/qr", panel: "restaurant_menu" },
  { prefix: "/dashboard/restaurant", panel: "restaurant_pos" },
  { prefix: "/dashboard/pos", panel: "pos" },
  { prefix: "/dashboard/sales", panel: "sales" },
  { prefix: "/dashboard/purchase", panel: "purchase" },
  { prefix: "/dashboard/products", panel: "products" },
  { prefix: "/dashboard/inventory", panel: "products" },
  { prefix: "/dashboard/khata", panel: "khata" },
  { prefix: "/dashboard/accounts", panel: "accounts" },
  { prefix: "/dashboard/expenses", panel: "expenses" },
  { prefix: "/dashboard/reports", panel: "reports" },
  { prefix: "/dashboard/staff", panel: "staff" },
  { prefix: "/dashboard/backup", panel: "backup" },
  { prefix: "/dashboard/settings", panel: "settings" },
  { prefix: "/dashboard/registers", panel: "registers" },
  { prefix: "/dashboard/returns", panel: "returns" },
];

export function panelForDashboardPath(path: string): string | null {
  const sorted = [...PATH_RULES].sort((a, b) => b.prefix.length - a.prefix.length);
  for (const rule of sorted) {
    if (path === rule.prefix || path.startsWith(`${rule.prefix}/`)) {
      return rule.panel;
    }
  }
  if (path === "/dashboard" || path.startsWith("/dashboard?")) return "dashboard";
  return null;
}

export type ApiRbacRule = {
  pattern: RegExp;
  methods: string[];
  panel: string;
  level: AccessLevel;
};

export const API_RBAC_RULES: ApiRbacRule[] = [
  { pattern: /^\/api\/checkout/, methods: ["POST"], panel: "pos", level: "write" },
  { pattern: /^\/api\/void/, methods: ["POST", "DELETE"], panel: "sales", level: "delete" },
  { pattern: /^\/api\/purchase\/receive/, methods: ["POST"], panel: "purchase", level: "write" },
  { pattern: /^\/api\/purchase\/update/, methods: ["POST", "PATCH"], panel: "purchase", level: "edit" },
  { pattern: /^\/api\/stock-transfer/, methods: ["POST", "PUT", "PATCH"], panel: "products", level: "edit" },
  { pattern: /^\/api\/products\/batch-setup/, methods: ["POST"], panel: "products", level: "edit" },
  { pattern: /^\/api\/restaurant\/thermal-print/, methods: ["POST"], panel: "restaurant_kot", level: "write" },
  { pattern: /^\/api\/sync/, methods: ["POST"], panel: "pos", level: "write" },
  { pattern: /^\/api\/upload-receipt/, methods: ["POST"], panel: "sales", level: "write" },
  { pattern: /^\/api\/payment-submit/, methods: ["POST"], panel: "settings", level: "write" },
  { pattern: /^\/api\/notify/, methods: ["POST"], panel: "settings", level: "write" },
  { pattern: /^\/api\/reports\//, methods: ["GET"], panel: "reports", level: "read" },
  { pattern: /^\/api\/reports\//, methods: ["POST"], panel: "reports", level: "edit" },
  { pattern: /^\/api\/fbr/, methods: ["POST"], panel: "sales", level: "edit" },
  { pattern: /^\/api\/migrate/, methods: ["POST"], panel: "settings", level: "edit" },
  { pattern: /^\/api\/admin\//, methods: ["GET"], panel: "settings", level: "read" },
  { pattern: /^\/api\/admin\//, methods: ["POST", "PUT", "PATCH"], panel: "settings", level: "edit" },
  { pattern: /^\/api\/admin\//, methods: ["DELETE"], panel: "settings", level: "delete" },
  { pattern: /^\/api\/pay\/init/, methods: ["POST"], panel: "settings", level: "write" },
];

export function apiRoutePermission(
  pathname: string,
  method: string
): { panel: string; level: AccessLevel } | null {
  const m = method.toUpperCase();
  for (const rule of API_RBAC_RULES) {
    if (!rule.methods.includes(m)) continue;
    if (rule.pattern.test(pathname)) {
      return { panel: rule.panel, level: rule.level };
    }
  }
  return null;
}