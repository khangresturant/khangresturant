/** Guest fields on POS — optional; rider optional even on delivery (shows on slip when set). */

export type PosServiceMode = "dining" | "takeaway" | "delivery";

export function resolveRestaurantPosGuest(opts: {
  posMode: PosServiceMode;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  selectedCustomerId: string;
  partyName?: string | null;
  partyPhone?: string | null;
}): {
  customerName: string;
  customerPhone: string | null;
  customerAddress: string | null;
} {
  const typedName = opts.customerName.trim();
  const typedPhone = opts.customerPhone.trim();
  const typedAddress = opts.customerAddress.trim();
  const partyName = opts.partyName?.trim() || "";
  const partyPhone = opts.partyPhone?.trim() || "";

  const walkInLabel =
    opts.posMode === "delivery"
      ? "Delivery"
      : opts.posMode === "takeaway"
        ? "Takeaway"
        : "Walk-in Guest";

  const customerName =
    typedName ||
    partyName ||
    (opts.selectedCustomerId === "walkin" ? walkInLabel : "Guest");

  const customerPhone = typedPhone || partyPhone || null;
  const customerAddress = typedAddress || null;

  return { customerName, customerPhone, customerAddress };
}

export function kotGuestWarnings(
  posMode: PosServiceMode,
  guest: { customerName: string; customerPhone: string | null; customerAddress: string | null }
): string[] {
  /** Soft hints only — never block KOT / bill save. */
  const tips: string[] = [];
  if (posMode === "delivery") {
    if (!guest.customerPhone) {
      tips.push("Phone optional — add anytime before rider dispatch.");
    }
    if (!guest.customerAddress) {
      tips.push("Address optional — add before dispatch if needed.");
    }
  }
  return tips;
}

/** DB / RPC: empty optional fields → null; no delivery address off delivery mode. */
export function guestMetaForInvoiceDb(
  posMode: PosServiceMode,
  opts: {
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    selectedCustomerId: string;
    partyName?: string | null;
    partyPhone?: string | null;
  }
): {
  customer_name: string | null;
  customer_phone: string | null;
  customer_address: string | null;
} {
  const typedName = opts.customerName.trim();
  const partyName = opts.partyName?.trim() || "";
  const typedPhone = opts.customerPhone.trim();
  const partyPhone = opts.partyPhone?.trim() || "";

  let customer_name: string | null = typedName || null;
  if (!customer_name && opts.selectedCustomerId !== "walkin" && partyName) {
    customer_name = partyName;
  }

  const customer_phone = typedPhone || partyPhone || null;
  const customer_address =
    posMode === "delivery" ? opts.customerAddress.trim() || null : null;

  return { customer_name, customer_phone, customer_address };
}