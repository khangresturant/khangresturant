import type { ReceiptSettings } from "@/components/ReceiptTemplate";

/** Bottom blank feed before cutter (mm) from Settings → Thermal Print Margins. */
export function thermalBottomFeedMm(settings?: Partial<ReceiptSettings>): number {
  const n = Number(settings?.marginBottom ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(40, n));
}

export function thermalBottomFeedMetaTag(settings?: Partial<ReceiptSettings>): string {
  return `<meta name="x-thermal-bottom-feed-mm" content="${thermalBottomFeedMm(settings)}" />`;
}

/** Parse bottom-feed meta embedded in slip HTML (Electron / API PDF height). */
export function parseThermalBottomFeedMmFromHtml(html: string): number {
  const meta =
    html.match(
      /name=["']x-thermal-bottom-feed-mm["']\s+content=["']([\d.]+)["']/i
    ) ||
    html.match(
      /content=["']([\d.]+)["']\s+name=["']x-thermal-bottom-feed-mm["']/i
    );
  if (!meta) return 0;
  const n = Number(meta[1]);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(40, n));
}