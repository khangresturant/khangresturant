import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchRestaurantDealsForPos } from "@/lib/restaurant-deals-fetch";
import {
  normalizeDealItem,
  parseAllowedProductIds,
  slotLabelDisplay,
  type RestaurantDealItemRow,
} from "@/lib/restaurant-deal-slots";
import type { RestaurantDeal } from "@/lib/restaurant-deals";
import { normalizeRestaurantMenuSizeRows } from "@/lib/restaurant-menu-sizes-catalog";

export type PublicMenuSize = { name: string; price: number };
export type PublicMenuItem = {
  id: string;
  name: string;
  note?: string | null;
  sizes: PublicMenuSize[];
  fromPrice: number;
};
export type PublicMenuDealSlot = {
  label: string;
  kind: "fixed" | "choice";
  sizeName: string | null;
  quantity: number;
  fixedLine?: string;
  choiceOptions?: string[];
};

export type PublicMenuDeal = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  originalPrice: number | null;
  slots: PublicMenuDealSlot[];
};

export type PublicMenuSection = {
  id: string;
  title: string;
  kind: "items" | "deals" | "modifiers";
  items: PublicMenuItem[];
  deals?: PublicMenuDeal[];
  modifiers?: { id: string; name: string; price: number }[];
};

const PIZZA_CAT_ORDER = [
  "trending",
  "signature",
  "premium",
  "ultimate",
];

function sectionRank(name: string): number {
  const n = name.toLowerCase();
  if (n.includes("trending")) return 10;
  if (n.includes("signature flavour") || n.includes("signature flavor")) return 20;
  if (n.includes("premium crust")) return 30;
  if (n.includes("ultimate crust")) return 40;
  if (n.includes("pasta")) return 50;
  if (n.includes("burger")) return 60;
  if (n.includes("sandwich")) return 70;
  if (n.includes("wrap") || n.includes("calzone")) return 80;
  if (n.includes("roll")) return 90;
  if (n.includes("wing")) return 100;
  if (n.includes("fries") || n.includes("nugget") || n.includes("drumstick")) return 110;
  if (n.includes("platter")) return 120;
  if (n.includes("beverage") || n.includes("drink") || n.includes("water")) return 130;
  if (n.includes("deal zone")) return 200;
  if (n.includes("gen-z") || n.includes("genz")) return 210;
  return 500;
}

function isPizzaSection(title: string): boolean {
  const n = title.toLowerCase();
  return PIZZA_CAT_ORDER.some((k) => n.includes(k)) || n.includes("crust") || n.includes("trending");
}

export async function buildPublicRestaurantMenu(
  supabase: SupabaseClient,
  shopId: string
): Promise<{ shopName: string; sections: PublicMenuSection[] }> {
  const [shopRes, catRes, prodRes, sizesRes, modRes] = await Promise.all([
    supabase.from("shops").select("name").eq("id", shopId).maybeSingle(),
    supabase
      .from("categories")
      .select("id, name")
      .eq("shop_id", shopId)
      .order("name"),
    supabase
      .from("products")
      .select("id, name, category_id, sale_price_single, show_in_restaurant_pos, is_ingredient, note")
      .eq("shop_id", shopId)
      .order("name"),
    supabase
      .from("restaurant_menu_sizes")
      .select("id, product_id, size_name, price, sort_order, is_available")
      .eq("shop_id", shopId),
    supabase
      .from("restaurant_modifiers")
      .select("id, name, price_add, is_active, sort_order, applies_to")
      .eq("shop_id", shopId)
      .order("sort_order"),
  ]);

  const shopName = String(shopRes.data?.name || "Restaurant Menu");
  const categories = (catRes.data || []) as { id: string; name: string }[];

  const products = (prodRes.data || []).filter(
    (p: any) =>
      p.is_ingredient !== true &&
      String(p.is_ingredient) !== "true" &&
      p.show_in_restaurant_pos !== false
  ) as {
    id: string;
    name: string;
    category_id: string | null;
    sale_price_single: number;
    note?: string | null;
  }[];

  const sizesByProduct = new Map<string, PublicMenuSize[]>();
  for (const row of normalizeRestaurantMenuSizeRows(sizesRes.data)) {
    const list = sizesByProduct.get(row.product_id) || [];
    list.push({ name: row.size_name, price: Number(row.price) || 0 });
    sizesByProduct.set(row.product_id, list);
  }

  const sections: PublicMenuSection[] = [];
  const byCategory = new Map<string, PublicMenuItem[]>();

  for (const p of products) {
    const cid = p.category_id || "uncategorized";
    const sizes = sizesByProduct.get(p.id) || [];
    const item: PublicMenuItem = {
      id: p.id,
      name: p.name,
      note: p.note ?? null,
      sizes:
        sizes.length > 0
          ? sizes
          : [{ name: "Regular", price: Number(p.sale_price_single) || 0 }],
      fromPrice:
        sizes.length > 0
          ? Math.min(...sizes.map((s) => s.price))
          : Number(p.sale_price_single) || 0,
    };
    if (!byCategory.has(cid)) byCategory.set(cid, []);
    byCategory.get(cid)!.push(item);
  }

  const sortedCats = [...categories].sort(
    (a, b) => sectionRank(a.name) - sectionRank(b.name)
  );

  for (const cat of sortedCats) {
    const items = byCategory.get(cat.id);
    if (!items?.length) continue;
    items.sort((a, b) => a.name.localeCompare(b.name));
    sections.push({
      id: cat.id,
      title: cat.name,
      kind: "items",
      items,
    });
  }

  const uncategorized = byCategory.get("uncategorized");
  if (uncategorized?.length) {
    sections.push({
      id: "uncategorized",
      title: "Menu",
      kind: "items",
      items: uncategorized,
    });
  }

  const { deals: rawDeals } = await fetchRestaurantDealsForPos(supabase, shopId);

  const choiceProductIds = new Set<string>();
  for (const d of rawDeals) {
    for (const it of d.restaurant_deal_items || []) {
      const row = normalizeDealItem(it as RestaurantDealItemRow);
      if (row.item_type === "choice") {
        for (const id of parseAllowedProductIds(row.allowed_product_ids)) {
          choiceProductIds.add(id);
        }
      }
    }
  }
  const productNameById = new Map<string, string>();
  if (choiceProductIds.size > 0) {
    const { data: prods } = await supabase
      .from("products")
      .select("id, name")
      .eq("shop_id", shopId)
      .in("id", [...choiceProductIds]);
    for (const p of prods || []) {
      productNameById.set(String((p as { id: string }).id), String((p as { name: string }).name));
    }
  }
  for (const p of products) {
    productNameById.set(p.id, p.name);
  }

  const deals = rawDeals.map((d) => mapDealForPublicMenu(d, productNameById));
  const dealZone = deals.filter((d) => {
    const n = d.name.toLowerCase();
    return n.startsWith("deal ") || n.includes("birthday");
  });
  const genZ = deals.filter((d) => {
    const n = d.name.toLowerCase();
    return n.includes("gen-z") || n.includes("genz");
  });
  const otherDeals = deals.filter(
    (d) => !dealZone.includes(d) && !genZ.includes(d)
  );

  const dealSection = (title: string, list: PublicMenuDeal[], id: string) => {
    if (!list.length) return;
    sections.push({
      id,
      title,
      kind: "deals",
      items: [],
      deals: list,
    });
  };

  dealSection("The Deal Zone", dealZone, "deals-zone");
  dealSection("Gen-Z Deals", genZ, "deals-genz");
  dealSection("Deals", otherDeals, "deals-other");

  const mods = (modRes.data || []).filter(
    (m: any) => m.is_active !== false && m.is_active !== 0
  ) as { id: string; name: string; price_add: number }[];

  if (mods.length) {
    const pizzaMods = mods.filter((m) =>
      String((m as { applies_to?: string }).applies_to || "").includes("pizza")
    );
    const sauceMods = mods.filter((m) => {
      const n = m.name.toLowerCase();
      return (
        n.includes("sauce") ||
        n.includes("dip") ||
        String((m as { applies_to?: string }).applies_to || "") === "all"
      );
    });
    const extra = mods.filter((m) => !pizzaMods.includes(m) && !sauceMods.includes(m));

    if (pizzaMods.length) {
      sections.push({
        id: "mods-pizza",
        title: "Extra Pizza Toppings",
        kind: "modifiers",
        items: [],
        modifiers: pizzaMods.map((m) => ({
          id: m.id,
          name: m.name,
          price: Number(m.price_add) || 0,
        })),
      });
    }
    if (sauceMods.length) {
      sections.push({
        id: "mods-sauce",
        title: "Extra Dip Sauces",
        kind: "modifiers",
        items: [],
        modifiers: sauceMods.map((m) => ({
          id: m.id,
          name: m.name,
          price: Number(m.price_add) || 0,
        })),
      });
    }
    if (extra.length) {
      sections.push({
        id: "mods-other",
        title: "Extras",
        kind: "modifiers",
        items: [],
        modifiers: extra.map((m) => ({
          id: m.id,
          name: m.name,
          price: Number(m.price_add) || 0,
        })),
      });
    }
  }

  return { shopName, sections };
}

function mapDealForPublicMenu(
  deal: RestaurantDeal,
  productNameById: Map<string, string>
): PublicMenuDeal {
  const slots: PublicMenuDealSlot[] = (deal.restaurant_deal_items || []).map((raw) => {
    const row = normalizeDealItem(raw as RestaurantDealItemRow);
    const label = slotLabelDisplay(row);
    const qty = Number(row.quantity) || 1;
    const sizeName = row.size_name?.trim() || null;
    const isChoice = row.item_type === "choice";

    if (isChoice) {
      const ids = parseAllowedProductIds(row.allowed_product_ids);
      const choiceOptions = ids
        .map((id) => productNameById.get(id))
        .filter((n): n is string => Boolean(n))
        .sort((a, b) => a.localeCompare(b));
      return {
        label,
        kind: "choice" as const,
        sizeName,
        quantity: qty,
        choiceOptions,
      };
    }

    const pname =
      row.products?.name ||
      (row.product_id ? productNameById.get(String(row.product_id)) : null) ||
      "Item";
    const qtyPrefix = qty > 1 ? `${qty}× ` : "";
    const sizeSuffix = sizeName ? ` (${sizeName})` : "";
    return {
      label,
      kind: "fixed" as const,
      sizeName,
      quantity: qty,
      fixedLine: `${qtyPrefix}${pname}${sizeSuffix}`,
    };
  });

  return {
    id: deal.id,
    name: deal.name,
    description: deal.description ?? null,
    price: Number(deal.deal_price) || 0,
    originalPrice: Number(deal.original_price) || null,
    slots,
  };
}

export { isPizzaSection, sectionRank };