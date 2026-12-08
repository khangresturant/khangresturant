import { NextRequest, NextResponse } from "next/server";
import { buildScanOriginFromRequest } from "@/lib/network/lan-host";

export const runtime = "nodejs";

/** LAN-friendly origin for QR codes (same Wi‑Fi as this PC). */
export async function GET(request: NextRequest) {
  const host = request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto");
  const info = buildScanOriginFromRequest(host, proto);
  const shopId =
    process.env.PUBLIC_MENU_SHOP_ID?.trim() ||
    process.env.NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID?.trim() ||
    "";
  const menuPath = shopId
    ? `/public/menu?shop=${encodeURIComponent(shopId)}`
    : "/public/menu";
  return NextResponse.json({
    ...info,
    menuUrl: `${info.scanOrigin}${menuPath}`,
    hint:
      info.scanOrigin.startsWith("https://")
        ? "QR opens your live menu on this domain — guests scan with mobile data or Wi‑Fi."
        : info.lanIp && info.browserHost !== info.lanIp
          ? "QR uses your Wi‑Fi IP so guests can scan. Phone must be on the same network."
          : "Open on the billing PC to refresh QR with LAN IP.",
  });
}