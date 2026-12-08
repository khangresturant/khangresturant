import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildDealReceiptIncludes,
  dealMetaStringFromInvoiceLine,
  restaurantReceiptItemLabels,
} from "@/lib/restaurant-deal-slots";
import { isSupabaseMissingColumnError } from "@/lib/restaurant-ops";
import type { RestaurantKOTLine } from "@/lib/restaurant-receipt-print";

export function restaurantBillLineKey(parts: {
  product_id?: string;
  packing_name?: string | null;
}): string {
  return `${parts.product_id || "?"}::${parts.packing_name || ""}`;
}

export function restaurantCartBillLineKey(c: {
  productId: string;
  isDeal?: boolean;
  dealMeta?: string | null;
  sizeLabel?: string | null;
}): string {
  const pack = c.isDeal ? c.dealMeta || "" : c.sizeLabel || "";
  return `${c.productId}::${pack}`;
}

export type KitchenKotLineOpts = {
  dealTitleById?: Record<string, string>;
  category_id?: string | null;
  /** Menu product note / description (products.description). */
  productDescription?: string | null;
};

/** Kitchen DB stores one remarks column — keep deal/item text for KDS. */
export function encodeKitchenLineRemarksForStorage(
  line: Pick<RestaurantKOTLine, "description" | "remarks">
): string | null {
  const desc = (line.description || "").trim();
  const note = (line.remarks || "").trim();
  if (desc && note) return `${desc}\nNote: ${note}`;
  return desc || note || null;
}

/** Reverse {@link encodeKitchenLineRemarksForStorage} for KDS / kitchen_order_items reprint. */
export function decodeKitchenLineRemarksFromStorage(remarks?: string | null): {
  description: string | null;
  remarks: string | null;
} {
  const raw = (remarks || "").trim();
  if (!raw) return { description: null, remarks: null };
  const marker = "\nNote: ";
  const idx = raw.indexOf(marker);
  if (idx >= 0) {
    return {
      description: raw.slice(0, idx).trim() || null,
      remarks: raw.slice(idx + marker.length).trim() || null,
    };
  }
  return { description: raw, remarks: null };
}

/** Same item name / size / notes as POS cart + guest bill. */
export function cartItemToKitchenKotLine(
  item: {
    productId: string;
    name: string;
    sizeLabel?: string | null;
    isDeal?: boolean;
    dealMeta?: string | null;
    remarks?: string;
  },
  printQuantity: number,
  opts?: KitchenKotLineOpts
): RestaurantKOTLine & { product_id: string; category_id?: string | null } {
  const labels = restaurantReceiptItemLabels(
    item.name,
    item.dealMeta || item.sizeLabel || null,
    null,
    opts?.dealTitleById
  );
  const dealBreakdown =
    item.isDeal ? item.remarks?.trim() || labels.detail || "" : "";
  const waiterNote = item.isDeal ? "" : item.remarks?.trim() || "";
  return {
    product_id: item.productId,
    category_id: opts?.category_id ?? null,
    name: item.isDeal ? labels.title : item.name,
    quantity: printQuantity,
    description: dealBreakdown || null,
    remarks: waiterNote || null,
    sizeLabel: item.isDeal ? null : item.sizeLabel || null,
  };
}

export function invoiceDbItemToKitchenKotLine(
  row: {
    product_id?: string;
    quantity: number;
    packing_name?: string | null;
    custom_name?: string | null;
    products?: { name: string } | null;
  },
  printQuantity: number,
  opts?: KitchenKotLineOpts
): RestaurantKOTLine & { product_id: string; category_id?: string | null } {
  const baseName = row.products?.name || "Item";
  const dealMeta = dealMetaStringFromInvoiceLine(
    row.packing_name,
    row.custom_name
  );
  if (dealMeta) {
    const labels = restaurantReceiptItemLabels(
      baseName,
      dealMeta,
      row.custom_name,
      opts?.dealTitleById
    );
    const includes = buildDealReceiptIncludes(dealMeta);
    return cartItemToKitchenKotLine(
      {
        productId: row.product_id || "",
        name: `🎯 ${labels.title}`,
        isDeal: true,
        dealMeta,
        remarks: includes || "",
      },
      printQuantity,
      opts
    );
  }
  const displayName = row.packing_name
    ? `${baseName} (${row.packing_name})`
    : baseName;
  return cartItemToKitchenKotLine(
    {
      productId: row.product_id || "",
      name: displayName,
      sizeLabel: row.packing_name || undefined,
      isDeal: false,
    },
    printQuantity,
    opts
  );
}

export type InvoiceItemKitchenRow = {
  product_id?: string;
  quantity: number;
  unit_price?: number;
  packing_name?: string | null;
  custom_name?: string | null;
  menu_size_id?: string | null;
  products?: { name: string; category_id?: string | null } | null;
};

/** Match guest bill lines — full qty, size in name/column. */
export function invoiceItemsToKitchenKotLines(
  rows: InvoiceItemKitchenRow[],
  opts?: KitchenKotLineOpts & { productCategoryById?: Map<string, string> }
): (RestaurantKOTLine & { product_id: string; category_id?: string | null })[] {
  return rows.map((row) => {
    const pid = row.product_id || "";
    const category_id =
      opts?.productCategoryById?.get(pid) ??
      row.products?.category_id ??
      null;
    return invoiceDbItemToKitchenKotLine(row, Number(row.quantity) || 0, {
      ...opts,
      category_id,
    });
  });
}

/**
 * Canonical full-bill KOT lines (every dispatch / reprint / KDS hydrate must use this).
 * Never send partial deltas to kitchen for invoice-linked tickets.
 */
export async function fetchInvoiceKitchenKotLines(
  supabase: SupabaseClient,
  invoiceId: string,
  opts?: KitchenKotLineOpts
): Promise<(RestaurantKOTLine & { product_id: string; category_id?: string | null })[]> {
  const selectAttempts = [
    `
      product_id,
      quantity,
      unit_price,
      packing_name,
      custom_name,
      menu_size_id,
      products ( name, category_id )
    `,
    `
      product_id,
      quantity,
      unit_price,
      packing_name,
      products ( name, category_id )
    `,
    `
      product_id,
      quantity,
      unit_price,
      products ( name )
    `,
  ];

  let rows: Record<string, unknown>[] | null = null;
  let lastError: { message: string } | null = null;
  for (const sel of selectAttempts) {
    const { data, error } = await supabase
      .from("invoice_items")
      .select(sel)
      .eq("invoice_id", invoiceId);
    if (!error && data?.length) {
      rows = data as Record<string, unknown>[];
      break;
    }
    if (error) {
      lastError = error;
      const retry = selectAttempts.indexOf(sel) < selectAttempts.length - 1;
      if (
        retry &&
        (isSupabaseMissingColumnError(error.message, "menu_size_id") ||
          isSupabaseMissingColumnError(error.message, "custom_name") ||
          error.message.toLowerCase().includes("category_id"))
      ) {
        continue;
      }
      if (!retry) break;
    } else if (!data?.length) {
      return [];
    }
  }
  if (!rows?.length) {
    if (lastError) {
      throw new Error(lastError.message);
    }
    return [];
  }
  const productCategoryById = new Map<string, string>();
  const normalized: InvoiceItemKitchenRow[] = rows.map((row: Record<string, unknown>) => {
    const rel = row.products as
      | { name: string; category_id?: string | null }
      | { name: string; category_id?: string | null }[]
      | null
      | undefined;
    const products =
      rel == null ? null : Array.isArray(rel) ? rel[0] ?? null : rel;
    return {
      product_id: row.product_id,
      quantity: row.quantity,
      unit_price: row.unit_price,
      packing_name: row.packing_name,
      custom_name: row.custom_name,
      menu_size_id: row.menu_size_id,
      products,
    };
  });
  for (const row of normalized) {
    const pid = row.product_id;
    const cid = row.products?.category_id;
    if (pid && cid) productCategoryById.set(pid, cid);
  }
  return invoiceItemsToKitchenKotLines(normalized, {
    ...opts,
    productCategoryById,
  });
}