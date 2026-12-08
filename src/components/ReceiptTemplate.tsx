"use client";

import React from "react";
import { formatDateTime } from "@/lib/timezone";
import { getPublicAppUrl } from "@/lib/app-url";
import { resolveReceiptHeaderTypography } from "@/lib/receipt-header-typography";

// Centralized branding constant
export const SOFTWARE_BRANDING = "Falcon Shift";

// 1. Define the settings type
export type ReceiptSettings = {
  templateId: string;
  pageSize: "MM80" | "MM58" | "A4" | "A5";
  fontFamily: string;
  fontSize: number;
  /** Thermal header: shop name (defaults to base + 4px). */
  headerShopNameFontSize?: number;
  /** Tagline / slogan under shop name (defaults to base − 1px). */
  headerTaglineFontSize?: number;
  primaryColor: string;
  showLogo: boolean;
  logoUrl: string;
  showPhone: boolean;
  showAddress: boolean;
  showEmail: boolean;
  showWebsite: boolean;
  showHeaderTagline: boolean;
  headerTagline: string;
  footerText: string;
  showItemCode: boolean;
  showDiscount: boolean;
  showTax: boolean;
  showCustomerInfo: boolean;
  showPaymentMode: boolean;
  showBatchNumber?: boolean;
  showShelfLocation?: boolean;
  showExpiryDate?: boolean;
  mandatoryControlledDrugForm?: boolean;
  enableFBR?: boolean;
  showCostPriceOnPos?: boolean;
  fbrPosId?: string;
  fbrNtnStrn?: string;
  fbrAuthToken?: string;
  fbrEnvironment?: "sandbox" | "production";
  fbrSalesTaxRate?: number;
  showFbrQrCode?: boolean;
  thankYouMessage: string;
  borderStyle: "dashed" | "solid" | "double" | "none" | "stars";
  customUrduNote: string;
  billingLanguage?: string;
  selectedCurrency?: string;
  timezone?: string;
  marginLeft?: number; // In mm (0 to 30) for thermal alignment
  marginRight?: number; // In mm (0 to 30) for thermal alignment
  marginTop?: number; // In mm (0 to 30)
  marginBottom?: number; // In mm (0 to 40)
  /** Restaurant: Windows printer name for KOT / kitchen (saved in Business Details). */
  kitchenPrinterName?: string;
  /** Restaurant: Windows printer for guest bill + payment slip; empty = Windows default. */
  customerPrinterName?: string;
  /** Show company logo on KOT header. */
  restaurantLogoOnKot?: boolean;
  /** POS: auto-print KOT slip when sending to kitchen. */
  restaurantPrintKitchenOnKot?: boolean;
  /** Desktop: up to 2 printers; copy count 0 = skip that slip type on that printer. */
  restaurantPrinterSlots?: {
    name: string;
    kotCopies: number;
    guestBillCopies: number;
    paidReceiptCopies: number;
  }[];
  /** Category IDs → separate minimal KOT (qty only), e.g. Roti / Nan. */
  restaurantSimpleKotCategoryIds?: string[];
  /** Header on the simple KOT slip (default ROTI / NAN). */
  restaurantSimpleKotTitle?: string;
  /** When categories are set, also route lines whose names look like roti/naan. */
  restaurantSimpleKotMatchNames?: boolean;
  /** Heading on main kitchen KOT (default KITCHEN ORDER). */
  restaurantMainKotTitle?: string;
  /** 0 = Printer 1, 1 = Printer 2 for main kitchen items KOT. */
  restaurantMainKotPrinterSlot?: 0 | 1;
  /** Dedicated copy count for main KOT; 0 = use that printer's KOT copies. */
  restaurantMainKotCopies?: number;
  /** 0 = Printer 1, 1 = Printer 2 for the simple roti/naan slip only. */
  restaurantSimpleKotPrinterSlot?: 0 | 1;
  /** Dedicated copy count for simple KOT; 0 = use that printer's KOT copies. */
  restaurantSimpleKotCopies?: number;
  /** Category IDs → second separate KOT (e.g. Kathi), never mixed with roti slip. */
  restaurantSecondarySimpleKotCategoryIds?: string[];
  restaurantSecondarySimpleKotTitle?: string;
  restaurantSecondarySimpleKotMatchNames?: boolean;
  restaurantSecondarySimpleKotPrinterSlot?: 0 | 1;
  restaurantSecondarySimpleKotCopies?: number;
};

// Default Settings
export const DEFAULT_RECEIPT_SETTINGS: ReceiptSettings = {
  templateId: "restaurant-default",
  pageSize: "MM80",
  fontFamily: "monospace",
  fontSize: 11,
  primaryColor: "#3b82f6", // blue-500
  showLogo: false,
  logoUrl: "",
  showPhone: true,
  showAddress: true,
  showEmail: false,
  showWebsite: false,
  showHeaderTagline: true,
  headerTagline: "Global ERP POS System",
  footerText: "Exchange is possible within 3 days with invoice.",
  showItemCode: false,
  showDiscount: true,
  showTax: true,
  showCustomerInfo: true,
  mandatoryControlledDrugForm: true,
  enableFBR: false,
  fbrPosId: "",
  fbrNtnStrn: "",
  fbrAuthToken: "",
  fbrEnvironment: "sandbox",
  fbrSalesTaxRate: 18,
  showFbrQrCode: true,
  showPaymentMode: true,
  showBatchNumber: true,
  showShelfLocation: false,
  showExpiryDate: true,
  thankYouMessage: "Thank you for shopping with us!",
  borderStyle: "dashed",
  customUrduNote: "خریدہ ہوا مال واپس یا تبدیل نہیں ہوگا",
  billingLanguage: "en",
  selectedCurrency: "Rs",
  timezone: "auto",
  marginLeft: 0,
  marginRight: 0,
  marginTop: 0,
  marginBottom: 0,
  kitchenPrinterName: "",
  customerPrinterName: "",
  restaurantLogoOnKot: true,
  restaurantPrintKitchenOnKot: true,
  restaurantMainKotTitle: "KITCHEN ORDER",
  restaurantMainKotPrinterSlot: 0,
  restaurantMainKotCopies: 0,
  restaurantSimpleKotCategoryIds: [],
  restaurantSimpleKotTitle: "ROTI / NAN",
  restaurantSimpleKotMatchNames: true,
  restaurantSimpleKotPrinterSlot: 0,
  restaurantSimpleKotCopies: 0,
  restaurantSecondarySimpleKotCategoryIds: [],
  restaurantSecondarySimpleKotTitle: "KATHI",
  restaurantSecondarySimpleKotMatchNames: true,
  restaurantSecondarySimpleKotPrinterSlot: 0,
  restaurantSecondarySimpleKotCopies: 0,
};

// Receipt Designer: one default = current live print layout; others are optional alternatives.
export const RECEIPT_TEMPLATES = [
  {
    id: "restaurant-default",
    name: "Default (Current Print Layout)",
    desc: "Exactly what prints now: 80mm high-ink KOT, guest bill, payment & reprint slips.",
  },
  { id: "classic-thermal", name: "Classic Thermal", desc: "Standard monospace layout with dashed borders" },
  { id: "modern-carbon", name: "Modern Carbon", desc: "Sleek sans-serif, deep solid charcoal line breaks" },
  { id: "boutique-serif", name: "Boutique Serif", desc: "Elegant Playfair serif typography, double border accents" },
  { id: "minimalist-air", name: "Minimalist Air", desc: "Spacious margin, zero borders, premium clean alignment" },
  { id: "bold-stripe", name: "Bold Stripe", desc: "Thick colored banner bands framing the shop name header" },
  { id: "retro-double", name: "Retro Double-Line", desc: "Vintage terminal style using heavy double-equal symbols" },
  { id: "two-column-compact", name: "Two-Column Compact", desc: "Side-by-side key summary blocks to save receipt height" },
  { id: "qr-tech", name: "QR Tech", desc: "Modern technical style including QR code scan layout at bottom" },
  { id: "qr-tech-dual", name: "QR Tech (Dual QR)", desc: "Dual QR codes: Scan Digital Invoice + Scan to Visit VIP E-Commerce Store" },
  { id: "islamic-grace", name: "Islamic Grace", desc: "Traditional Bismillah Calligraphy header & Urdu friendly framing" },
  { id: "retail-grid", name: "Retail Grid", desc: "Clean borders surrounding every row and column cell" },
  { id: "paper-saver", name: "Paper Saver Extra", desc: "Micro font and zero paddings optimized to reduce paper waste" },
  { id: "corp-invoice", name: "Corporate Invoice", desc: "Structured business style with formal metadata & signature lines" },
  { id: "midnight-shaded", name: "Midnight Shaded", desc: "Solid charcoal banner headings with soft shaded sub-blocks" },
  { id: "artistic-corner", name: "Artistic Corner", desc: "Stylish borders only enclosing the corner sections" },
  { id: "accent-gradient", name: "Accent Gradient", desc: "Modern gradient line bar at the top edge with colored highlights" }
];

// Sample Invoice Data for Preview
export const SAMPLE_PREVIEW_INVOICE = {
  id: "INV-2026-9875",
  created_at: new Date().toISOString(),
  customer_name: "Muhammad Ali (Walk-in)",
  customer_phone: "0300-1234567",
  payment_mode: "cash",
  received_amount: 1500,
  tax_amount: 45.50,
  discount: 50.00,
  total_amount: 1445.50,
  items: [
    { 
      name: "Super Habib Cooking Oil 1L", 
      quantity: 2, 
      price: 520, 
      packingName: "Pack of 1", 
      code: "OIL-SH-01",
      note: JSON.stringify({ translations: { ur: "سپر حبیب کوکنگ آئل 1 لیٹر", ar: "سوبر حبيب زيت الطبخ", fa: "روغن سرخ‌کردنی حبیب", ps: "حبيب د پخلي غوړي", sd: "سپرب حبيب ڪوڪنگ آئل" } })
    },
    { 
      name: "Sufi Banaspati Ghee 500g", 
      quantity: 1, 
      price: 290, 
      packingName: "Box-Mini", 
      code: "GHEE-S-02",
      note: JSON.stringify({ translations: { ur: "صوفی بنسپتی گھی 500 گرام", ar: "سوفي سمن نباتي", fa: "روغن جامد صوفی", ps: "صوفي نباتي غوړي", sd: "صوفي بناسپتي گيهه" } })
    },
    { 
      name: "National Chilli Garlic Sauce 300g", 
      quantity: 3, 
      price: 70, 
      packingName: "Bottle", 
      code: "SAUCE-NAT-05",
      note: JSON.stringify({ translations: { ur: "نیشنل چلی گارلک سوس 300 گرام", ar: "ناشيونال صلصة الثوم الحار", fa: "سس سیر و چیلی نشنال", ps: "نیشنل د هوږې مرچ ساس", sd: "نيشنل چلي گارلڪ ساس" } })
    }
  ]
};

interface ReceiptTemplateProps {
  settings: ReceiptSettings;
  invoice: any;
  shopDetails: {
    name: string;
    phone?: string;
    address?: string;
    email?: string;
    website?: string;
  };
}

export function ReceiptTemplate({ settings, invoice, shopDetails }: ReceiptTemplateProps) {
  const mergedSettings = { ...DEFAULT_RECEIPT_SETTINGS, ...settings };
  let {
    templateId,
    pageSize,
    fontFamily,
    fontSize,
    primaryColor,
    showLogo,
    logoUrl,
    showPhone,
    showAddress,
    showEmail,
    showWebsite,
    showHeaderTagline,
    headerTagline,
    footerText,
    showItemCode,
    showDiscount,
    showTax,
    showCustomerInfo,
    showPaymentMode,
    showBatchNumber = true,
    showShelfLocation = false,
    showExpiryDate = true,
    mandatoryControlledDrugForm,
    enableFBR,
    fbrPosId,
    fbrNtnStrn,
    fbrAuthToken,
    fbrEnvironment,
    fbrSalesTaxRate,
    showFbrQrCode = true,
    thankYouMessage,
    borderStyle,
    customUrduNote,
    billingLanguage,
    selectedCurrency
  } = mergedSettings;

  const currencySymbol = selectedCurrency || "Rs";

  const receiptBillNo =
    (invoice?.order_number && String(invoice.order_number).trim()) ||
    (invoice?.id ? invoice.id.slice(0, 8).toUpperCase() : "PREVIEW");

  // Determine width based on Page Size setting
  let containerWidth = "w-full max-w-full";
  if (pageSize === "A4" || pageSize === "A5") {
    containerWidth = "w-full max-w-full";
  }

  // Determine Font Family Class based on template or explicit setting
  let fontStyleClass = "font-mono";
  if (fontFamily === "sans-serif" || ["modern-carbon", "minimalist-air", "bold-stripe", "two-column-compact", "qr-tech-dual", "paper-saver", "midnight-shaded", "accent-gradient", "corp-invoice"].includes(templateId)) {
    fontStyleClass = "font-sans tracking-tight";
  }
  if (fontFamily === "serif" || templateId === "boutique-serif") {
    fontStyleClass = "font-serif";
  }
  if (fontFamily === "urdu" || templateId === "islamic-grace") {
    fontStyleClass = "font-sans";
  }

  // Helper to render dividers tailored to each template
  const renderDivider = () => {
    if (borderStyle === "none" || templateId === "minimalist-air") {
      return <div className="my-1.5 border-b border-transparent"></div>;
    }
    
    if (borderStyle === "stars" || templateId === "retro-double") {
      return (
        <div className="text-center text-black font-bold tracking-widest select-none overflow-hidden h-3 leading-none my-1 font-mono text-[9px]">
          ========================================
        </div>
      );
    }

    if (templateId === "boutique-serif" || borderStyle === "double") {
      return <div className="my-1.5 border-t-2 border-b border-double border-black"></div>;
    }

    if (templateId === "modern-carbon" || borderStyle === "solid") {
      return <div className="my-1.5 border-t border-black"></div>;
    }

    if (templateId === "bold-stripe") {
      return <div className="my-1.5 border-t-2 border-black"></div>;
    }

    if (templateId === "islamic-grace") {
      return (
        <div className="flex items-center justify-center gap-1.5 my-1 text-black font-bold text-[8.5px]">
          <div className="flex-1 border-t border-black/40"></div>
          <div>۞</div>
          <div className="flex-1 border-t border-black/40"></div>
        </div>
      );
    }

    let borderClass = "border-dashed";
    return (
      <div 
        className={`my-1.5 border-t ${borderClass}`} 
        style={{ borderColor: "#000000" }}
      ></div>
    );
  };

  // Calculate invoice subtotal (before discount and tax)
  const itemsList = invoice?.items || [];
  const grossSubtotal = itemsList.reduce((sum: number, item: any) => sum + ((item.price || 0) * (item.quantity || 0)), 0);
  const totalItemDiscount = itemsList.reduce((sum: number, item: any) => {
    const gross = (item.price || 0) * (item.quantity || 0);
    const net = item.subtotal !== undefined ? item.subtotal : gross;
    return sum + Math.max(0, gross - net);
  }, 0);
  const subtotal = Math.max(0, grossSubtotal - totalItemDiscount);

  const getItemDisplayName = (item: any, lang?: string) => {
    const defaultName = item.name || item.products?.name || "Item";
    if (!lang || lang === "en") return defaultName;
    
    const tNames = item.translated_names || item.translatedNames || item.products?.translated_names || item.products?.translatedNames;
    if (tNames) {
      if (typeof tNames === "object" && tNames[lang]) {
        return tNames[lang];
      }
      if (typeof tNames === "string" && tNames.trim().startsWith("{")) {
        try {
          const parsed = JSON.parse(tNames);
          if (parsed[lang]) return parsed[lang];
        } catch (e) {}
      }
    }

    const noteStr = item.note || item.products?.note;
    if (noteStr) {
      if (typeof noteStr === "string" && noteStr.trim().startsWith("{")) {
        try {
          const parsed = JSON.parse(noteStr);
          if (parsed.translations && parsed.translations[lang]) {
            return parsed.translations[lang];
          }
        } catch (e) {}
      } else if (typeof noteStr === "object" && noteStr !== null) {
        if (noteStr.translations && noteStr.translations[lang]) {
          return noteStr.translations[lang];
        }
      }
    }
    return defaultName;
  };

  const headerType = resolveReceiptHeaderTypography(mergedSettings);

  const leftMm = Number(mergedSettings.marginLeft || 0);
  const rightMm = Number(mergedSettings.marginRight || 0);
  const topMm = Number(mergedSettings.marginTop || 0);
  const bottomMm = Number(mergedSettings.marginBottom || 0);

  return (
    <div 
      className={`mx-auto bg-white text-black ${containerWidth} ${fontStyleClass} thermal-receipt-view`}
      style={{ 
        fontSize: `${templateId === "paper-saver" ? Math.min(fontSize, 9.5) : fontSize}px`, 
        lineHeight: templateId === "paper-saver" ? "1.2" : "1.35",
        color: "#000000",
        width: "100%",
        maxWidth: "100%",
        boxSizing: "border-box",
        overflowWrap: "anywhere",
        WebkitFontSmoothing: "none",
        MozOsxFontSmoothing: "grayscale",
        textRendering: "geometricPrecision",
        paddingLeft: `${Math.max(0, leftMm)}mm`,
        paddingRight: `${Math.max(0, rightMm)}mm`,
        paddingTop: `${Math.max(0, topMm)}mm`,
        paddingBottom: `${Math.max(0, bottomMm)}mm`,
      }}
    >
      {/* 1. Gradient & Accent Edge Decoration */}
      {templateId === "accent-gradient" && (
        <div className="h-1.5 -mx-2 -mt-2 mb-2 bg-black rounded-t-sm"></div>
      )}

      {templateId === "corp-invoice" && (
        <div className="text-center pb-1 mb-1 border-b-2 border-black">
          <div className="text-[10px] font-black uppercase tracking-widest bg-black text-white px-3 py-0.5 rounded-xs">
            Commercial Tax Invoice
          </div>
        </div>
      )}

      {/* 2. Distinctive Header Section Per Template */}
      <div className="text-center space-y-0.5 mb-2">
        {/* Islamic grace header */}
        {templateId === "islamic-grace" && (
          <div className="text-[12px] font-bold text-center text-black mb-1 font-serif leading-tight">
            بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ
          </div>
        )}

        {logoUrl.trim() ? (
          <div className="flex justify-center mb-1">
            <img src={logoUrl.trim()} alt="" className="receipt-logo h-9 w-auto max-w-full object-contain" />
          </div>
        ) : null}

        {/* Shop Name Layouts */}
        {templateId === "bold-stripe" ? (
          <div className="bg-black text-white py-1.5 px-2 my-1 rounded-sm text-center">
            <h2 className="text-sm font-black uppercase tracking-wider text-white">{shopDetails.name || "Falcon Swift Store"}</h2>
            {showHeaderTagline && headerTagline && (
              <p
                className="text-white font-bold mt-0.5 tracking-wide"
                style={{ fontSize: `${headerType.taglinePx}px` }}
              >
                {headerTagline}
              </p>
            )}
          </div>
        ) : templateId === "midnight-shaded" ? (
          <div className="bg-black text-white py-1 px-3 rounded-full inline-block my-1 text-center">
            <h2 className="text-xs font-black tracking-widest text-white uppercase">{shopDetails.name || "Falcon Swift Store"}</h2>
          </div>
        ) : templateId === "boutique-serif" ? (
          <div className="my-1 text-center">
            <h2 className="text-base font-bold tracking-widest uppercase font-serif text-black">{shopDetails.name || "Falcon Swift Store"}</h2>
            <p className="text-[8px] font-serif italic text-zinc-600 mt-0.5">~ Luxury Boutique POS ~</p>
          </div>
        ) : templateId === "retro-double" ? (
          <div className="my-0.5 text-center font-mono">
            <p className="text-[8px] tracking-widest">*** OFFICIAL SALE RECEIPT ***</p>
            <h2 className="text-sm font-black uppercase tracking-tight text-black">{shopDetails.name || "Falcon Swift Store"}</h2>
          </div>
        ) : (
          <h2
            className="font-black uppercase tracking-wide leading-tight text-black"
            style={{ fontSize: `${headerType.shopNamePx}px` }}
          >
            {shopDetails.name || "Falcon Swift Store"}
          </h2>
        )}

        {/* Tagline (Standard templates) */}
        {templateId !== "bold-stripe" && showHeaderTagline && headerTagline && (
          <p
            className="text-black font-bold leading-snug"
            style={{ fontSize: `${headerType.taglinePx}px` }}
          >
            {headerTagline}
          </p>
        )}

        {/* Contact details */}
        {(shopDetails.address?.trim() || shopDetails.phone?.trim() || shopDetails.email?.trim() || shopDetails.website?.trim()) && (
          <div className="text-[9px] text-zinc-800 font-medium space-y-0.5 pt-0.5">
            {shopDetails.address?.trim() && showAddress !== false && <p>{shopDetails.address}</p>}
            <div className="flex justify-center gap-2 flex-wrap">
              {shopDetails.phone?.trim() && showPhone !== false && <div>Ph: {shopDetails.phone}</div>}
              {shopDetails.email?.trim() && <div>Email: {shopDetails.email}</div>}
            </div>
            {shopDetails.website?.trim() && <p className="font-bold underline">{shopDetails.website}</p>}
          </div>
        )}

        {/* FBR Tier-1 POS Header Strip */}
        {enableFBR && (
          <div className="my-1.5 p-1 border border-black rounded text-center space-y-0.5 font-mono text-black">
            <div className="flex items-center justify-center gap-1 font-black text-[9.5px] text-black">
              <div>🇵🇰</div>
              <div>FBR INVOICE (Tier-1 POS)</div>
            </div>
            <div className="flex justify-between items-center text-[8.5px] text-black font-bold px-1">
              <div>POS ID: {fbrPosId || "100001"}</div>
              <div>NTN: {fbrNtnStrn || "0000000-0"}</div>
            </div>
            <div className="text-[8px] font-black text-black truncate border-t border-black/30 pt-0.5 mt-0.5">
              FBR USIN: {invoice?.fbr_usin || `${fbrPosId || '100001'}-${(invoice?.id || 'PREVIEW').slice(0, 8).toUpperCase()}`}
            </div>
          </div>
        )}
      </div>

      {renderDivider()}

      {/* 3. Metadata & Customer Info (Theme Specific Layouts) */}
      {templateId === "two-column-compact" ? (
        <div className="grid grid-cols-2 gap-1.5 text-[8.5px] font-bold text-black my-1 border border-black/30 p-1.5 rounded-sm">
          <div>
            <div className="text-zinc-500 font-normal">Date: </div>
            <div>{formatDateTime(invoice?.created_at || new Date(), settings.timezone)}</div>
          </div>
          <div className="text-right">
            <div className="text-zinc-500 font-normal">Inv#: </div>
            <div className="font-black font-mono">#{receiptBillNo}</div>
          </div>
          {showCustomerInfo && invoice?.customer_name && (
            <div className="col-span-2 border-t border-dashed border-black/30 pt-1 flex justify-between">
              <div>Cust: <div className="font-black">{invoice.customer_name}</div></div>
              {invoice.customer_phone && <div className="font-mono">{invoice.customer_phone}</div>}
            </div>
          )}
        </div>
      ) : templateId === "corp-invoice" ? (
        <div className="border border-black p-1.5 rounded-xs text-[8.5px] space-y-0.5 my-1.5 font-sans">
          <div className="flex justify-between font-bold">
            <div>Invoice No: <div className="font-black font-mono">#{receiptBillNo}</div></div>
            <div>Date: {formatDateTime(invoice?.created_at || new Date(), settings.timezone)}</div>
          </div>
          {showCustomerInfo && invoice?.customer_name && (
            <div className="border-t border-black/30 pt-1 mt-1 flex justify-between font-medium">
              <div>Bill To (Buyer): <strong className="text-black">{invoice.customer_name}</strong></div>
              {invoice.customer_phone && <div>Ph: {invoice.customer_phone}</div>}
            </div>
          )}
        </div>
      ) : templateId === "retro-double" ? (
        <div className="font-mono text-[8.5px] text-black font-bold space-y-0.5 my-1">
          <div className="flex justify-between border-b border-dotted border-black pb-0.5">
            <div>DATE: {new Date(invoice?.created_at || Date.now()).toLocaleDateString()}</div>
            <div>TIME: {new Date(invoice?.created_at || Date.now()).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</div>
          </div>
          <div className="flex justify-between pt-0.5">
            <div>RECEIPT: #{receiptBillNo}</div>
            {showCustomerInfo && invoice?.customer_name && <div>CL: {invoice.customer_name}</div>}
          </div>
        </div>
      ) : (
        <div className="text-[9px] text-black space-y-0.5 my-1.5">
          <div className="flex justify-between items-center font-bold">
            <div>Date: {formatDateTime(invoice?.created_at || new Date(), settings.timezone)}</div>
            <div className="font-black">
              {invoice?.status === "quotation" || invoice?.payment_mode === "quotation"
                ? `Quot: #${receiptBillNo}`
                : `Inv: #${receiptBillNo}`
              }
            </div>
          </div>

          {showCustomerInfo && (invoice?.customer_name) && (
            <div className="pt-0.5 font-bold flex flex-wrap gap-x-2 gap-y-0.5">
              <div>Customer: <div className="font-black">{invoice.customer_name}</div></div>
              {invoice.customer_phone && <div>· Ph: {invoice.customer_phone}</div>}
              {invoice.customer_cnic && <div>· CNIC: {invoice.customer_cnic}</div>}
              {invoice.customer_father_name && <div>· S/O: {invoice.customer_father_name}</div>}
              {invoice.crop_season && <div>· Season: {invoice.crop_season}</div>}
            </div>
          )}

          {(invoice?.status === "quotation" || invoice?.payment_mode === "quotation") && (
            <div className="border border-black text-black text-center font-black py-0.5 text-[9px] rounded uppercase mt-1">
              {billingLanguage === "ur" ? "Quotation / Estimate (تخمینہ)" : "Quotation / Estimate"}
            </div>
          )}
        </div>
      )}

      {renderDivider()}

      {/* 4. Table Layouts based on template settings */}
      <table className="w-full text-left my-1.5 border-collapse" style={{ tableLayout: "fixed", width: "100%", maxWidth: "100%" }}>
        <colgroup>
          <col style={{ width: "46%" }} />
          <col style={{ width: "12%" }} />
          <col style={{ width: "21%" }} />
          <col style={{ width: "21%" }} />
        </colgroup>
        <thead>
          {templateId === "bold-stripe" ? (
            <tr className="bg-black text-white text-[8.5px] font-black uppercase">
              <th className="py-1 px-1.5">Item Description</th>
              <th className="text-center py-1 px-1 w-8">Qty</th>
              <th className="text-right py-1 px-1 w-12">Price</th>
              <th className="text-right py-1 px-1.5 w-14">Amount</th>
            </tr>
          ) : templateId === "retail-grid" ? (
            <tr className="border border-black text-[8.5px] font-black text-black bg-slate-50 uppercase">
              <th className="p-1 border-r border-black">Item</th>
              <th className="text-center p-1 border-r border-black w-8">Qty</th>
              <th className="text-right p-1 border-r border-black w-12">Price</th>
              <th className="text-right p-1 w-14">Amt</th>
            </tr>
          ) : templateId === "boutique-serif" ? (
            <tr className="border-b-2 border-black font-serif italic text-[9px] font-bold text-black">
              <th className="pb-1 pr-1">Article / Description</th>
              <th className="text-center pb-1 w-8">Qty</th>
              <th className="text-right pb-1 w-12">Rate</th>
              <th className="text-right pb-1 w-14">Total</th>
            </tr>
          ) : (
            <tr className={`border-b border-black text-[9px] font-black text-black ${templateId === "minimalist-air" ? "border-b-0 pb-2" : ""}`}>
              <th className="pb-1 pr-1">Item</th>
              <th className="text-center pb-1 w-8">Qty</th>
              <th className="text-right pb-1 w-12">Price</th>
              <th className="text-right pb-1 w-14">Amt</th>
            </tr>
          )}
        </thead>
        <tbody className={`text-[9.5px] text-black ${templateId === "retail-grid" ? "border border-black" : ""}`}>
          {itemsList.map((item: any, idx: number) => {
            const unitPrice = Number(item.price !== undefined ? item.price : (item.sale_price !== undefined ? item.sale_price : (item.unit_price || 0)));
            const lineTotal = Number(item.subtotal !== undefined ? item.subtotal : (unitPrice * (item.quantity || 1)));
            return (
              <tr key={idx} className={templateId === "paper-saver" ? "py-0.5 leading-tight" : "py-1"}>
                {/* Product Name & details */}
                <td className={`py-1 pr-1.5 ${templateId === "retail-grid" ? "p-1 border-r border-b border-black" : templateId === "modern-carbon" ? "border-b border-black/10 py-1.5" : ""}`}>
                  <div>
                    <p className={`font-black leading-tight text-black ${billingLanguage === "ur" ? "font-nastaleeq text-right text-[10.5px]" : ""}`}>
                      {getItemDisplayName(item, billingLanguage)}
                    </p>
                    <div className="flex gap-1.5 flex-wrap text-[8px] font-medium text-zinc-700 mt-0.5">
                      {showItemCode && (item.code || item.products?.code) && (
                        <div className="font-mono border border-black/40 px-0.5 rounded-xs">{item.code || item.products?.code}</div>
                      )}
                      {item.packingName && <div>({item.packingName})</div>}
                      {item.warranty && <div className="border border-black/40 px-0.5 rounded-xs">Warr: {item.warranty}</div>}
                      {showShelfLocation && (item.shelf_location || item.shelfLocation || item.products?.shelf_location) && (
                        <div className="border border-black/40 px-0.5 rounded-xs">
                          Shelf: {item.shelf_location || item.shelfLocation || item.products?.shelf_location}
                        </div>
                      )}
                      {showBatchNumber && (item.batch_number || item.batchNumber) && (
                        <div className="border border-black/40 px-0.5 rounded-xs font-mono">
                          Batch: {item.batch_number || item.batchNumber}
                          {showExpiryDate && (item.expiry_date || item.expiryDate) && ` · Exp: ${item.expiry_date || item.expiryDate}`}
                        </div>
                      )}
                    </div>
                    {item.sold_imeis && (
                      <p className="font-mono text-[7.5px] font-bold text-black mt-0.5 leading-tight break-all">
                        IMEIs: {item.sold_imeis}
                      </p>
                    )}
                  </div>
                </td>
                {/* Quantity */}
                <td className={`text-center py-1 font-mono font-bold text-black ${templateId === "retail-grid" ? "p-1 border-r border-b border-black" : templateId === "modern-carbon" ? "border-b border-black/10" : ""}`}>
                  {item.quantity}
                </td>
                {/* Unit Price */}
                <td className={`text-right py-1 font-mono font-bold text-black whitespace-nowrap ${templateId === "retail-grid" ? "p-1 border-r border-b border-black" : templateId === "modern-carbon" ? "border-b border-black/10" : ""}`}>
                  {unitPrice.toLocaleString(undefined, { minimumFractionDigits: unitPrice % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}
                </td>
                {/* Total Line Amount */}
                <td className={`text-right py-1 font-mono font-bold text-black whitespace-nowrap ${templateId === "retail-grid" ? "p-1 border-b border-black" : templateId === "modern-carbon" ? "border-b border-black/10" : ""}`}>
                  {lineTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {renderDivider()}

      {/* 5. Summary and Totals Section (Theme Specific) */}
      <div className="space-y-1 my-1.5 text-black font-bold text-[9px]">
        {/* Gross Subtotal */}
        {totalItemDiscount > 0 && (
          <div className="flex justify-between items-center">
            <div>Gross Total:</div>
            <div className="font-mono font-black">{currencySymbol} {grossSubtotal.toFixed(2)}</div>
          </div>
        )}

        {/* Item Discount */}
        {totalItemDiscount > 0 && (
          <div className="flex justify-between items-center">
            <div>Item Discounts:</div>
            <div className="font-mono font-black">-{currencySymbol} {totalItemDiscount.toFixed(2)}</div>
          </div>
        )}

        {/* Subtotal */}
        <div className="flex justify-between items-center">
          <div>Subtotal:</div>
          <div className="font-mono font-black">{currencySymbol} {subtotal.toFixed(2)}</div>
        </div>

        {/* Tax */}
        {showTax && (invoice?.tax_amount > 0) && (
          <div className="flex justify-between items-center">
            <div>Tax ({invoice.tax_rate ? `${invoice.tax_rate}%` : ""}):</div>
            <div className="font-mono font-black">{currencySymbol} {Number(invoice.tax_amount).toFixed(2)}</div>
          </div>
        )}

        {/* Discount */}
        {showDiscount && (invoice?.discount > 0) && (
          <div className="flex justify-between items-center">
            <div>Discount:</div>
            <div className="font-mono font-black">-{currencySymbol} {Number(invoice.discount).toFixed(2)}</div>
          </div>
        )}

        {/* Govt Fertilizer Subsidy */}
        {invoice?.subsidy_amount > 0 && (
          <>
            <div className="flex justify-between items-center border border-black/40 px-1 rounded">
              <div>Govt Subsidy:</div>
              <div className="font-mono font-black">-{currencySymbol} {Number(invoice.subsidy_amount).toFixed(2)}</div>
            </div>
            {invoice.subsidy_voucher && (
              <div className="text-[8px] font-bold text-right">
                Voucher Code: {invoice.subsidy_voucher}
              </div>
            )}
          </>
        )}

        {/* Grand Total Styles per Template */}
        {templateId === "midnight-shaded" || templateId === "bold-stripe" ? (
          <div className="flex justify-between items-center p-1.5 rounded-xs text-white font-black bg-black my-1">
            <div className="tracking-wide">TOTAL RECEIVABLE:</div>
            <div className="font-mono text-sm">{currencySymbol} {Number(invoice?.total_amount || 0).toFixed(2)}</div>
          </div>
        ) : templateId === "modern-carbon" ? (
          <div className="border-2 border-black p-1.5 rounded-md flex justify-between items-center my-1.5 bg-slate-50">
            <div className="font-black text-[10px] uppercase tracking-wider">Net Amount:</div>
            <div className="font-mono text-sm font-black">{currencySymbol} {Number(invoice?.total_amount || 0).toFixed(2)}</div>
          </div>
        ) : templateId === "boutique-serif" ? (
          <div className="flex justify-between items-center py-1 border-y-2 border-double border-black font-serif font-black text-black my-1">
            <div className="tracking-widest uppercase">Amount Payable:</div>
            <div className="font-mono text-sm">{currencySymbol} {Number(invoice?.total_amount || 0).toFixed(2)}</div>
          </div>
        ) : templateId === "retro-double" ? (
          <div className="font-mono text-center my-1 border-y-2 border-black py-1">
            <div className="flex justify-between font-black text-sm">
              <div>*** TOTAL:</div>
              <div>{currencySymbol} {Number(invoice?.total_amount || 0).toFixed(2)} ***</div>
            </div>
          </div>
        ) : templateId === "minimalist-air" ? (
          <div className="flex justify-between items-center pt-2 text-black font-black text-sm">
            <div>Total:</div>
            <div className="font-mono font-extrabold">{currencySymbol} {Number(invoice?.total_amount || 0).toFixed(2)}</div>
          </div>
        ) : (
          <div className="flex justify-between items-center py-1 border-y border-black text-black font-black my-1">
            <div>Total Receivable:</div>
            <div className="font-mono text-sm font-black">
              {currencySymbol} {Number(invoice?.total_amount || 0).toFixed(2)}
            </div>
          </div>
        )}

        {/* Payment mode & breakdown */}
        {showPaymentMode && invoice?.payment_mode && (
          <div className="pt-0.5 space-y-0.5">
            <div className="flex justify-between">
              <div>Payment Mode:</div>
              <div className="font-black uppercase">
                {invoice.payment_mode === "quotation" 
                  ? "Quotation / Estimate" 
                  : invoice.payment_mode === "emi" 
                    ? "Installments (EMI)" 
                    : invoice.payment_mode}
              </div>
            </div>
            
            {((invoice.payment_mode === "credit" || invoice.payment_mode === "emi" || invoice.payment_mode === "partial") ||
              (Number(invoice.received_amount ?? invoice.paid_amount ?? 0) > 0 && Math.max(0, Number(invoice.total_amount || 0) - Number(invoice.received_amount ?? invoice.paid_amount ?? 0)) > 0)) && (
              <>
                <div className="flex justify-between font-bold">
                  <div>{invoice.payment_mode === "emi" ? "Down Payment:" : (billingLanguage === "ur" ? "نقد وصولی (Cash Paid):" : "Cash Paid:")}</div>
                  <div className="font-mono font-black">{currencySymbol} {Number(invoice.received_amount !== undefined && invoice.received_amount !== null ? invoice.received_amount : (invoice.paid_amount || 0)).toFixed(2)}</div>
                </div>
                <div className="flex justify-between font-black border-t border-dashed border-black/40 pt-0.5">
                  <div>{invoice.payment_mode === "emi" ? "EMI Debt Balance:" : (billingLanguage === "ur" ? "Udhaar Balance (کھاتا):" : "Balance Due:")}</div>
                  <div className="font-mono">{currencySymbol} {Math.max(0, Number(invoice.total_amount || 0) - Number(invoice.received_amount !== undefined && invoice.received_amount !== null ? invoice.received_amount : (invoice.paid_amount || 0))).toFixed(2)}</div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Installment Plan Schedule Display */}
        {invoice?.payment_mode === "emi" && invoice?.emiSchedules && invoice.emiSchedules.length > 0 && (
          <div className="mt-2 border-t border-black pt-1.5 space-y-1 text-left">
            <div className="flex justify-between items-center text-[8.5px] font-black text-black border-b border-black pb-0.5">
              <div>📅 {billingLanguage === "ur" ? "Installment Plan (اقساط کا شیڈول):" : "Installment Schedule:"}</div>
              <div className="text-[7.5px] font-mono border border-black px-1">
                {invoice.emiSchedules.length} Payments
              </div>
            </div>
            
            <div className="space-y-0.5 font-mono text-[8px] font-bold text-black">
              {invoice.emiSchedules.map((s: any) => (
                <div key={s.installmentNum} className="flex justify-between border-b border-dotted border-black/40 pb-0.5 last:border-b-0">
                  <div>Inst #{s.installmentNum}: {new Date(s.dueDate).toLocaleDateString()}</div>
                  <div className="font-black">
                    {currencySymbol} {Number(s.amount).toFixed(2)} {s.status === 'paid' && '✓'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Customer Outstanding / Kul Baqaya ── */}
        {/* Only shown when a real customer is selected AND has a non-zero balance */}
        {invoice?.customer_balance !== undefined &&
          invoice?.customer_balance !== null &&
          Math.abs(Number(invoice.customer_balance)) > 0.009 && (
          <div className="mt-2 border-t-2 border-black pt-1.5 space-y-0.5">
            {/* Previous (pre-this-bill) balance */}
            <div className="flex justify-between items-center text-[8.5px] font-black text-black">
              <div>
                {billingLanguage === "ur" ? "پچھلا بقایا / Prev Balance:" : "Previous Balance:"}
              </div>
              <div className="font-mono">
                {currencySymbol}{" "}
                {(Number(invoice.customer_balance) - (
                  (invoice.payment_mode === "credit" || invoice.payment_mode === "partial")
                    ? Math.max(0, Number(invoice.total_amount || 0) - Number(invoice.received_amount ?? invoice.paid_amount ?? 0))
                    : 0
                )).toFixed(2)}
              </div>
            </div>
            {/* This bill's added credit (if credit/partial) */}
            {(invoice.payment_mode === "credit" || invoice.payment_mode === "partial") &&
              Math.max(0, Number(invoice.total_amount || 0) - Number(invoice.received_amount ?? invoice.paid_amount ?? 0)) > 0.009 && (
              <div className="flex justify-between items-center text-[8.5px] font-bold text-black">
                <div>{billingLanguage === "ur" ? "+ اس بل کا بقایا:" : "+ This Bill Due:"}</div>
                <div className="font-mono">
                  {currencySymbol}{" "}
                  {Math.max(0, Number(invoice.total_amount || 0) - Number(invoice.received_amount ?? invoice.paid_amount ?? 0)).toFixed(2)}
                </div>
              </div>
            )}
            {/* Grand total outstanding - bold black strip */}
            <div className="flex justify-between items-center py-1 px-1.5 rounded font-black text-[9px] text-white bg-black mt-0.5">
              <div>
                {billingLanguage === "ur" ? "کُل بقایا / Total Due:" : "Total Outstanding:"}
              </div>
              <div className="font-mono">
                {currencySymbol} {Math.abs(Number(invoice.customer_balance)).toFixed(2)}
              </div>
            </div>
          </div>
        )}
      </div>


      {renderDivider()}

      {/* 6. Footer section (Theme Specific) */}
      <div className="text-center text-[8.5px] text-zinc-800 font-bold space-y-1 pt-0.5">
        {invoice?.status === "quotation" || invoice?.payment_mode === "quotation" ? (
          <>
            <p className="font-black text-black">{billingLanguage === "ur" ? "Estimate Only / صرف تخمینہ" : "Estimate Only"}</p>
            <p className="italic text-[8px] text-zinc-600">This is a price estimate. Prices valid for 7 days.</p>
          </>
        ) : (
          <>
            {thankYouMessage && <p className="font-black text-black">{thankYouMessage}</p>}
            {footerText && <p className="font-medium text-zinc-600 text-[8px]">{footerText}</p>}
          </>
        )}

        {/* QR Code Layout (Single QR Tech) */}
        {templateId === "qr-tech" && (
          <div className="flex flex-col items-center justify-center py-2 my-1 border border-black/30 bg-slate-50 p-2 rounded-lg space-y-1">
            <div className="text-[7.5px] font-black uppercase tracking-wider bg-black text-white px-2 py-0.5 rounded-full">
              ⚡ Digital Receipt Verified
            </div>
            <div className="w-16 h-16 bg-white border border-black p-0.5 flex items-center justify-center rounded overflow-hidden shadow-xs">
              <img 
                src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&margin=0&data=${encodeURIComponent(
                  typeof window !== "undefined" && invoice?.id && invoice.id !== "PREVIEW"
                    ? `${window.location.origin}/public/receipt/${invoice.id}` 
                    : getPublicAppUrl()
                )}`} 
                alt="Digital Receipt QR" 
                className="receipt-logo w-full h-full object-contain"
              />
            </div>
            <div className="text-[7px] text-zinc-500 font-mono">Scan on mobile to view & download PDF</div>
          </div>
        )}

        {/* QR Code Layout (Dual QR Support) */}
        {templateId === "qr-tech-dual" && (
          <div className="flex items-center justify-center gap-3 py-1.5 my-1 border-y border-dashed border-black">
            {/* QR 1: Digital Bill */}
            <div className="flex flex-col items-center space-y-0.5 border border-black/20 p-1.5 rounded bg-slate-50">
              <div className="w-12 h-12 bg-white border border-black p-0.5 flex items-center justify-center rounded overflow-hidden">
                <img 
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&margin=0&data=${encodeURIComponent(
                    typeof window !== "undefined" && invoice?.id && invoice.id !== "PREVIEW"
                      ? `${window.location.origin}/public/receipt/${invoice.id}` 
                      : getPublicAppUrl()
                  )}`} 
                  alt="Digital Receipt QR" 
                  className="receipt-logo w-full h-full object-contain"
                />
              </div>
              <div className="text-[7px] font-black text-black">Digital Bill</div>
            </div>

            {/* QR 2: E-Commerce Store */}
            <div className="flex flex-col items-center space-y-0.5 border border-black/20 p-1.5 rounded bg-slate-50">
              <div className="w-12 h-12 bg-white border border-black p-0.5 flex items-center justify-center rounded overflow-hidden">
                <img 
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&margin=0&data=${encodeURIComponent(
                    typeof window !== "undefined"
                      ? `${window.location.origin}/store/faizan-mobile-shop` 
                      : getPublicAppUrl()
                  )}`} 
                  alt="Online Web Store QR" 
                  className="receipt-logo w-full h-full object-contain"
                />
              </div>
              <div className="text-[7px] font-black text-black">Online Store</div>
            </div>
          </div>
        )}

        {/* Corporate Signature Block */}
        {templateId === "corp-invoice" && (
          <div className="pt-4 pb-1 text-left">
            <div className="flex justify-between items-end border-t border-black/40 pt-4">
              <div className="text-[7.5px] text-zinc-500">
                <p>E. &amp; O.E.</p>
                <p>Goods once sold are subject to terms.</p>
              </div>
              <div className="text-center">
                <div className="w-24 border-b border-black mb-1"></div>
                <div className="text-[7.5px] font-bold uppercase">Authorized Signature</div>
              </div>
            </div>
          </div>
        )}

        {/* Official FBR Verification QR Code */}
        {enableFBR && showFbrQrCode !== false && (
          <div className="flex flex-col items-center justify-center py-1.5 my-1.5 border-y border-black space-y-0.5 text-center">
            <div className="w-16 h-16 bg-white border border-black p-0.5 flex items-center justify-center rounded overflow-hidden">
              <img 
                src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&margin=0&data=${encodeURIComponent(
                  invoice?.fbr_qr_code || `https://gst.fbr.gov.pk/qrcode?invoice=${invoice?.id || 'DEMO'}&posid=${fbrPosId || '100001'}&usin=${fbrPosId || '100001'}-${(invoice?.id || 'PREVIEW').slice(0, 8).toUpperCase()}`
                )}`} 
                alt="FBR Tax Asaan QR" 
                className="receipt-logo w-full h-full object-contain"
              />
            </div>
            <div className="space-y-0.5">
              <p className="text-[8px] font-black text-black flex items-center justify-center gap-1">
                🇵🇰 FBR Tax Asaan Verified
              </p>
              <p className="text-[7px] font-medium text-zinc-700">Scan via FBR Asaan Tax App</p>
            </div>
          </div>
        )}

        {invoice?.status === "quotation" || invoice?.payment_mode === "quotation" ? (
          <p 
            className="text-black font-black mt-1.5 text-center" 
            style={billingLanguage === "ur" ? { 
              fontFamily: "Nastaliq, 'Noto Nastaliq Urdu', system-ui", 
              fontSize: `${fontSize + 2}px`, 
              direction: "rtl" 
            } : {}}
          >
            {billingLanguage === "ur" ? "یہ بل نہیں ہے، صرف نرخوں کا تخمینہ ہے" : "This is a price estimate, not a bill."}
          </p>
        ) : (
          billingLanguage === "ur" && customUrduNote && (
            <p 
              className="text-black font-black mt-1.5 text-center" 
              style={{ 
                fontFamily: "Nastaliq, 'Noto Nastaliq Urdu', system-ui", 
                fontSize: `${fontSize + 2}px`, 
                direction: "rtl" 
              }}
            >
              {customUrduNote}
            </p>
          )
        )}

        {/* Brand attribution */}
        <p className="text-[7.5px] font-medium text-zinc-500 pt-1 tracking-tight">
          Powered by Falcon Shift
        </p>
      </div>
    </div>
  );
}
