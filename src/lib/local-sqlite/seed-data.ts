export const FLAME9_LOCAL_SHOP_ID = "flame9-shop-local";
export const FLAME9_LOCAL_USER_ID = "flame9-admin-local";
export const FLAME9_STAFF_USER_ID = "flame9-staff-local";
export const FLAME9_RIDER_USER_ID = "flame9-rider-local";

export const FLAME9_STATION_IDS = {
  grill: "st-grill",
  fry: "st-fry",
  oven: "st-oven",
  bar: "st-bar",
  dessert: "st-dessert",
} as const;

/** Persisted with every new print_settings row — selects restaurant high-ink slips. */
export const FLAME9_DEFAULT_RECEIPT_DESIGN_SETTINGS = {
  templateId: "restaurant-default",
  activeLanguages: ["en", "ur"],
  billingLanguage: "en",
} as const;

/** Default logins when using local SQLite (no cloud Supabase). */
export const FLAME9_LOCAL_LOGINS = {
  admin: { email: "admin@flame9.pizza", password: "admin123", role: "superadmin", name: "Flame 9 Admin" },
  staff: { email: "staff@flame9.pizza", password: "staff123", role: "staff", name: "POS Staff" },
} as const;

export function getFlame9SeedData(tableName: string): unknown[] {
  const shopId = FLAME9_LOCAL_SHOP_ID;
  const userId = FLAME9_LOCAL_USER_ID;

  switch (tableName) {
    case "shops":
      return [
        {
          id: shopId,
          name: "Flame 9 Pizza House & Café",
          industry_type: "restaurant",
          subscription_tier: "premium",
          subscription_expires_at: null,
          allow_negative_stock: true,
          has_loyalty: true,
          has_gift_cards: false,
          has_ecommerce: false,
        },
      ];
    case "user_profiles":
      return [
        {
          id: userId,
          shop_id: shopId,
          name: FLAME9_LOCAL_LOGINS.admin.name,
          email: FLAME9_LOCAL_LOGINS.admin.email,
          role: "superadmin",
          ui_preferences: {},
          permissions: {
            panels: {
              dashboard: true,
              pos: true,
              sales: true,
              registers: true,
              purchase: true,
              products: true,
              categories: true,
              brands: true,
              units: true,
              khata: true,
              returns: true,
              expenses: true,
              accounts: true,
              reports: true,
              staff: true,
              backup: true,
            },
            actions: {
              edit_bill: true,
              delete_bill: true,
              edit_account: true,
              delete_account: true,
            },
          },
        },
        {
          id: FLAME9_STAFF_USER_ID,
          shop_id: shopId,
          name: FLAME9_LOCAL_LOGINS.staff.name,
          email: FLAME9_LOCAL_LOGINS.staff.email,
          role: "staff",
          ui_preferences: {},
          permissions: {
            panels: {
              dashboard: true,
              pos: true,
              sales: true,
              registers: true,
              purchase: false,
              products: false,
              categories: false,
              brands: false,
              units: false,
              khata: false,
              returns: true,
              expenses: false,
              accounts: false,
              reports: false,
              staff: false,
              backup: false,
            },
            actions: { edit_bill: false, delete_bill: false, edit_account: false, delete_account: false },
          },
        },
      ];
    case "categories":
      return [{ id: "lbbs6qyvy", shop_id: shopId, name: "Karais" }];
    case "products":
      return [
        {
          id: "54e0f6td2",
          shop_id: shopId,
          name: "Chicken Karai",
          unit: null,
          purchase_price_single: 0,
          sale_price_single: 1700,
          current_stock: 0,
          min_stock_level: 5,
          category_id: "lbbs6qyvy",
          is_ingredient: false,
          not_discounted: false,
          show_in_restaurant_pos: true,
        },
        {
          id: "8imo1jd09",
          shop_id: shopId,
          name: "karahig",
          unit: null,
          purchase_price_single: 0,
          sale_price_single: 1500,
          current_stock: 0,
          min_stock_level: 5,
          category_id: "lbbs6qyvy",
          is_ingredient: false,
          not_discounted: false,
          show_in_restaurant_pos: true,
        },
        {
          id: "inuags43u",
          shop_id: shopId,
          name: "Chicken",
          unit: "kg",
          purchase_price_single: 691.954,
          sale_price_single: 0,
          current_stock: 23.55,
          min_stock_level: 5,
          category_id: "lbbs6qyvy",
          is_ingredient: true,
          note: "RAW_INGREDIENT",
        },
        {
          id: "xpmo74ts6",
          shop_id: shopId,
          name: "Ghee",
          unit: "kg",
          purchase_price_single: 584.6827,
          sale_price_single: 0,
          current_stock: 21.9,
          min_stock_level: 5,
          category_id: "lbbs6qyvy",
          is_ingredient: true,
          note: "RAW_INGREDIENT",
        },
      ];
    case "product_recipes":
      return [
        { id: "dkqw0ad8d", parent_product_id: "54e0f6td2", ingredient_product_id: "inuags43u", quantity: 0.4, menu_size_id: "hznv8zngc" },
        { id: "jdwkg2jjd", parent_product_id: "54e0f6td2", ingredient_product_id: "xpmo74ts6", quantity: 0.25, menu_size_id: "hznv8zngc" },
        { id: "4awp6yc7d", parent_product_id: "54e0f6td2", ingredient_product_id: "inuags43u", quantity: 0.75, menu_size_id: "k3stwchir" },
        { id: "3cz5tv63q", parent_product_id: "54e0f6td2", ingredient_product_id: "xpmo74ts6", quantity: 0.45, menu_size_id: "k3stwchir" },
        { id: "s695xhkcg", parent_product_id: "8imo1jd09", ingredient_product_id: "inuags43u", quantity: 1, menu_size_id: "23r8yqhnj" },
        { id: "4hle5pdfy", parent_product_id: "8imo1jd09", ingredient_product_id: "xpmo74ts6", quantity: 1, menu_size_id: "lcfoyb1ms" },
        { id: "iji3f4446", parent_product_id: "8imo1jd09", ingredient_product_id: "inuags43u", quantity: 1, menu_size_id: "xoi0lp4ea" },
      ];
    case "cash_accounts":
      return [
        { id: "acc-cash-flame9", shop_id: shopId, name: "Cash in Hand", current_balance: 0 },
        { id: "acc-bank-flame9", shop_id: shopId, name: "Bank Account", current_balance: 0 },
        { id: "acc-online-flame9", shop_id: shopId, name: "Online / JazzCash", current_balance: 0 },
      ];
    case "register_sessions":
      return [];
    case "invoice_items":
      return [];
    case "invoices":
      return [];
    case "payment_submissions":
      return [];
    case "account_transactions":
      return [];
    case "credit_transactions":
      return [];
    case "parties":
      return [
        { id: "walkin", shop_id: shopId, name: "Walk-in Customer", phone: null, current_balance: 0, type: "customer" },
        { id: "uuse2hchn", shop_id: shopId, type: "supplier", name: "ahmad", phone: null, address: null, current_balance: 0 },
      ];
    case "restaurant_tables":
      return [];
    case "company_details":
      return [
        {
          id: shopId,
          shop_id: shopId,
          name: "Flame 9 Pizza House & Café",
          phone: "",
          email: "admin@flame9.pizza",
          logo_path: "",
          website: "",
        },
      ];
    case "print_settings":
      return [
        {
          id: `print-${shopId}`,
          shop_id: shopId,
          receipt_page_size: "MM80",
          receipt_font: "monospace",
          receipt_font_size: 11,
          receipt_design_settings: { ...FLAME9_DEFAULT_RECEIPT_DESIGN_SETTINGS },
        },
      ];
    case "restaurant_stations":
      return [
        { id: FLAME9_STATION_IDS.grill, shop_id: shopId, name: "Grill", kitchen_hub: "Main Kitchen", sort_order: 1, is_active: true },
        { id: FLAME9_STATION_IDS.fry, shop_id: shopId, name: "Fry", kitchen_hub: "Main Kitchen", sort_order: 2, is_active: true },
        { id: FLAME9_STATION_IDS.oven, shop_id: shopId, name: "Oven / Pizza", kitchen_hub: "Main Kitchen", sort_order: 3, is_active: true },
        { id: FLAME9_STATION_IDS.bar, shop_id: shopId, name: "Bar / Drinks", kitchen_hub: "Bar", sort_order: 4, is_active: true },
        { id: FLAME9_STATION_IDS.dessert, shop_id: shopId, name: "Dessert", kitchen_hub: "Pastry", sort_order: 5, is_active: true },
      ];
    case "kitchen_orders":
      return [];
    case "kitchen_order_items":
      return [];
    case "restaurant_modifiers":
      return [];
    case "restaurant_menu_sizes":
      return [
        { id: "hznv8zngc", shop_id: shopId, product_id: "54e0f6td2", size_name: "Half", price: 1100, sort_order: 0, is_available: true },
        { id: "k3stwchir", shop_id: shopId, product_id: "54e0f6td2", size_name: "Full", price: 1700, sort_order: 1, is_available: true },
        { id: "23r8yqhnj", shop_id: shopId, product_id: "8imo1jd09", size_name: "Medium", price: 1500, sort_order: 0, is_available: true },
        { id: "lcfoyb1ms", shop_id: shopId, product_id: "8imo1jd09", size_name: "Small", price: 1000, sort_order: 1, is_available: true },
        { id: "xoi0lp4ea", shop_id: shopId, product_id: "8imo1jd09", size_name: "Half", price: 1500, sort_order: 2, is_available: true },
      ];
    case "restaurant_deals":
      return [
        {
          id: "isbycw3g5",
          shop_id: shopId,
          name: "deal1",
          description: null,
          original_price: 5000,
          deal_price: 4000,
          discount_percentage: 0,
          is_active: true,
        },
      ];
    case "restaurant_deal_items":
      return [
        { id: "mkggichgl", deal_id: "isbycw3g5", product_id: "54e0f6td2", quantity: 1, size_name: "Half", item_type: "fixed", slot_label: "Slot 1", allowed_product_ids: null },
        { id: "xhm5r36jg", deal_id: "isbycw3g5", product_id: null, quantity: 1, size_name: "Half", item_type: "choice", slot_label: "Slot 2", allowed_product_ids: ["8imo1jd09", "54e0f6td2"] },
      ];
    case "restaurant_reservations":
      return [];
    case "restaurant_waiter_calls":
      return [];
    case "warehouses":
      return [
        {
          id: "wh-ing-godown-local",
          shop_id: shopId,
          name: "Ingredient Godown",
          location: "Main ingredient warehouse / godown",
          created_at: new Date().toISOString(),
        },
        {
          id: "wh-kitchen-store-local",
          shop_id: shopId,
          name: "Kitchen Store",
          location: "Prep / back kitchen storage",
          created_at: new Date().toISOString(),
        },
      ];
    case "stock":
      return [];
    case "stock_adjustments":
      return [];
    case "purchase_orders":
      return [];
    case "purchase_order_items":
      return [];
    case "product_wastage":
      return [];
    case "product_variants":
      return [];
    default:
      return [];
  }
}

export const FLAME9_SQLITE_TABLES = [
  "shops",
  "user_profiles",
  "categories",
  "products",
  "product_recipes",
  "parties",
  "cash_accounts",
  "restaurant_tables",
  "restaurant_stations",
  "kitchen_orders",
  "kitchen_order_items",
  "restaurant_modifiers",
  "restaurant_menu_sizes",
  "restaurant_reservations",
  "restaurant_deals",
  "restaurant_deal_items",
  "restaurant_waiter_calls",
  "company_details",
  "print_settings",
  "invoices",
  "invoice_items",
  "payment_submissions",
  "register_sessions",
  "account_transactions",
  "credit_transactions",
  "warehouses",
  "stock",
  "stock_adjustments",
  "purchase_orders",
  "purchase_order_items",
  "product_wastage",
  "product_variants",
];
