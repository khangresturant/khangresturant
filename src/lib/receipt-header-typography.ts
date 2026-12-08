import type { ReceiptSettings } from "@/components/ReceiptTemplate";

export type ReceiptHeaderTypography = {
  basePx: number;
  shopNamePx: number;
  taglinePx: number;
  contactPx: number;
};

/** Receipt Designer base size → shop name, tagline (company ke neeche), contact lines. */
export function resolveReceiptHeaderTypography(
  settings?: Partial<ReceiptSettings>
): ReceiptHeaderTypography {
  const basePx = Math.min(Math.max(Number(settings?.fontSize) || 11, 8), 20);
  const shopDefault = Math.min(basePx + 4, 26);
  const taglineDefault = Math.max(8, basePx - 1);
  const shopNamePx = Math.min(
    Math.max(Number(settings?.headerShopNameFontSize) || shopDefault, 10),
    28
  );
  const taglinePx = Math.min(
    Math.max(Number(settings?.headerTaglineFontSize) || taglineDefault, 8),
    22
  );
  const contactPx = Math.min(Math.max(basePx, 8), 18);
  return { basePx, shopNamePx, taglinePx, contactPx };
}