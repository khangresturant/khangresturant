/**
 * Shared sharp thermal text rules — every receipt template (Default, Modern Carbon, etc.).
 * Maximum ink: solid #000 on white; preserves white-on-black header bars only.
 */
export const THERMAL_SHARP_TEXT_CSS = `
*, *::before, *::after {
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
  color-adjust: exact !important;
}
html, body, .receipt-container, .thermal-slip-root, .thermal-receipt-view {
  -webkit-font-smoothing: none !important;
  -moz-osx-font-smoothing: grayscale !important;
  text-rendering: geometricPrecision !important;
}
.text-black,
.text-black\\/10, .text-black\\/20, .text-black\\/30, .text-black\\/40,
.text-slate-400, .text-slate-500, .text-slate-600, .text-slate-700,
.text-gray-500, .text-muted-foreground,
.receipt-container, .thermal-receipt-view,
.receipt-container .info, .receipt-container .totals, .receipt-container .header,
.receipt-container .footer, .receipt-container th, .receipt-container td,
.receipt-container p, .receipt-container span:not(.text-white),
.kitchen-order-heading, .section-title, .shop-name {
  color: #000000 !important;
  -webkit-text-fill-color: #000000 !important;
}
.bg-black, .bg-slate-900, .bg-zinc-900 {
  background-color: #000000 !important;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
}
.text-white,
.bg-black .text-white,
.bg-black h1, .bg-black h2, .bg-black h3, .bg-black th, .bg-black td,
.bg-black span, .bg-black div, .bg-black p {
  color: #ffffff !important;
  -webkit-text-fill-color: #ffffff !important;
  -webkit-text-stroke: 0 !important;
  text-shadow: none !important;
}
.receipt-developed-by {
  text-align: center;
  font-size: 10px;
  padding: 6px 0 2px;
  margin: 0;
  line-height: 1.2;
  color: #000000 !important;
}
hr, .receipt-hairline,
.receipt-container hr,
.border-black, .border-black\\/10, .border-black\\/20, .border-black\\/30, .border-black\\/40,
.border-t, .border-b, .border-l, .border-r, .border, .border-2,
.border-t-2, .border-b-2, .border-y, .border-x, .border-y-2, .border-y-4,
.divide-y > * + *, .divide-black\\/30 > * + *,
.receipt-container table,
.receipt-container th, .receipt-container td {
  border-color: #000000 !important;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
}
hr, .receipt-hairline {
  border-top-color: #000000 !important;
  border-top-width: 1px !important;
  opacity: 1 !important;
}
.receipt-container [style*="border"][style*="#000"],
.receipt-container [style*="border-top: 1px dashed #000"] {
  border-color: #000000 !important;
}

/* —— All themes / server print: force dark text (overrides grays & inline styles) —— */
html, body,
.thermal-slip-root,
.thermal-receipt-view,
.receipt-container {
  background: #ffffff !important;
  color: #000000 !important;
  -webkit-text-fill-color: #000000 !important;
}
.thermal-slip-root *:not(img):not(svg),
.thermal-receipt-view *:not(img):not(svg),
.receipt-container *:not(img):not(svg) {
  opacity: 1 !important;
  text-shadow: none !important;
  -webkit-text-stroke: 0 !important;
}
.thermal-slip-root *:not(img):not(svg):not(.text-white),
.thermal-receipt-view *:not(img):not(svg):not(.text-white),
.receipt-container *:not(img):not(svg):not(.text-white),
p, span, div, td, th, li, label, strong, em, small, h1, h2, h3, h4, h5, h6,
.info, .info p, .totals, .totals p, .footer, .bill-item, .kitchen-order-heading {
  color: #000000 !important;
  -webkit-text-fill-color: #000000 !important;
}
.text-slate-300, .text-slate-400, .text-slate-500, .text-slate-600, .text-slate-700, .text-slate-800, .text-slate-900,
.text-gray-400, .text-gray-500, .text-gray-600, .text-gray-700,
.text-zinc-400, .text-zinc-500, .text-zinc-600, .text-zinc-700, .text-zinc-800,
.text-neutral-500, .text-muted-foreground, .text-foreground\\/70, .text-foreground\\/80,
[style*="color:#3"], [style*="color:#4"], [style*="color:#5"], [style*="color:#6"],
[style*="color:#7"], [style*="color:#8"], [style*="color:#9"], [style*="color:#a"],
[style*="color:#b"], [style*="color:#c"], [style*="color: #3"], [style*="color: #4"],
[style*="color: #5"], [style*="color: #6"], [style*="color: rgb"], [style*="color:rgb"] {
  color: #000000 !important;
  -webkit-text-fill-color: #000000 !important;
}
.bg-black .text-white,
.bg-black *:not(img):not(svg),
.bg-slate-900 .text-white,
.bg-zinc-900 .text-white,
.text-white.bg-black,
[style*="background:#000"] .text-white,
[style*="background-color:#000"] .text-white,
[style*="background: #000"] .text-white {
  color: #ffffff !important;
  -webkit-text-fill-color: #ffffff !important;
}
@media print {
  html, body, .thermal-slip-root, .receipt-container, .thermal-receipt-view {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    color-adjust: exact !important;
  }
  *:not(img):not(svg):not(.text-white) {
    color: #000000 !important;
    -webkit-text-fill-color: #000000 !important;
    opacity: 1 !important;
  }
  .bg-black, .bg-black *:not(img):not(svg),
  .text-white {
    color: #ffffff !important;
    -webkit-text-fill-color: #ffffff !important;
  }
}
`;

/** Extra bold + solid table headers for thermal heads (on top of THERMAL_SHARP_TEXT_CSS). */
export const THERMAL_MAX_INK_BOOST_CSS = `
.receipt-container .header p,
.receipt-container .info p,
.receipt-container .totals p,
.receipt-container .footer p,
.receipt-container td,
.receipt-container .bill-item {
  font-weight: 600 !important;
  color: #000000 !important;
  -webkit-text-fill-color: #000000 !important;
}
.receipt-container .shop-tagline {
  font-weight: 700 !important;
  font-style: normal !important;
  color: #000000 !important;
  -webkit-text-fill-color: #000000 !important;
}
.receipt-container .shop-contact {
  font-weight: 700 !important;
  color: #000000 !important;
  -webkit-text-fill-color: #000000 !important;
}
.receipt-container .shop-name,
.receipt-container .header .shop-name {
  font-weight: 900 !important;
  color: #000000 !important;
  -webkit-text-fill-color: #000000 !important;
  letter-spacing: 0.02em !important;
}
.receipt-container strong,
.receipt-container b,
.receipt-container th,
.receipt-container .total-label,
.receipt-container .total-value {
  font-weight: 800 !important;
  color: #000000 !important;
  -webkit-text-fill-color: #000000 !important;
}
.receipt-container table th {
  background: #ffffff !important;
  color: #000000 !important;
  -webkit-text-fill-color: #000000 !important;
  border-color: #000000 !important;
}
.thermal-slip-root,
.thermal-receipt-view {
  font-weight: 600 !important;
}
.thermal-slip-root *:not(img):not(svg):not(.text-white),
.thermal-receipt-view *:not(img):not(svg):not(.text-white) {
  color: #000000 !important;
  -webkit-text-fill-color: #000000 !important;
  opacity: 1 !important;
}
`;

/** @deprecated Use THERMAL_SHARP_TEXT_CSS */
export const THERMAL_HIGH_INK_CSS = `${THERMAL_SHARP_TEXT_CSS}\n${THERMAL_MAX_INK_BOOST_CSS}`;

/** Kitchen KOT only — larger type, solid rules, crisp thermal output. */
export const THERMAL_KOT_HIGH_RES_CSS = `
.receipt-container,
.receipt-container .info,
.receipt-container table,
.receipt-container .kitchen-order-heading,
.receipt-container .section-title {
  -webkit-font-smoothing: none !important;
  -moz-osx-font-smoothing: grayscale !important;
  text-rendering: geometricPrecision !important;
}
.receipt-container .kitchen-order-heading,
.receipt-container .section-title,
.kitchen-order-heading,
.section-title {
  font-size: 17px !important;
  font-weight: 900 !important;
  line-height: 1.2 !important;
  letter-spacing: 0.04em !important;
  color: #000000 !important;
}
.receipt-container .info p,
.receipt-container .info strong {
  font-size: 12px !important;
  font-weight: 700 !important;
  line-height: 1.3 !important;
  color: #000000 !important;
}
.receipt-container table.kitchen-section-items th,
.receipt-container table.cols-2 th,
.receipt-container table.cols-3 th,
.receipt-container table th {
  font-size: 12px !important;
  font-weight: 900 !important;
  border-bottom: 1px solid #000 !important;
  background: transparent !important;
  color: #000000 !important;
}
.receipt-container table.kitchen-section-items td,
.receipt-container table.cols-2 td,
.receipt-container table.cols-3 td,
.receipt-container table td {
  font-size: 13px !important;
  font-weight: 700 !important;
  border-bottom: 1px solid #000 !important;
  color: #000000 !important;
}
.receipt-container table td.qty,
.receipt-container table th.qty {
  font-size: 15px !important;
  font-weight: 900 !important;
}
.receipt-container table td.product {
  font-size: 13px !important;
  font-weight: 800 !important;
}
.receipt-container .header .shop-name,
.receipt-container .shop-name {
  font-size: 15px !important;
  font-weight: 900 !important;
}
`;