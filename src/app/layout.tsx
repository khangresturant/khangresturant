import { AccountsAiAgentWidget } from "@/components/ai/AccountsAiAgentWidget";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { buildSafeFont } from "@/lib/fonts/build-safe-font";
import { Toaster } from "@/components/ui/sonner";
import { LanguageProvider } from "@/context/LanguageContext";
import { RegisterSW } from "@/components/sync/RegisterSW";
import { isFlame9Brand } from "@/lib/deployment/flame9-brand";

const geistSans = buildSafeFont("--font-geist-sans");
const geistMono = buildSafeFont("--font-geist-mono");

export const metadata: Metadata = {
  metadataBase: new URL("https://theaccounts.cloud"),
  title: {
    default: "Falcon Swift | #1 All-in-One Cloud ERP, Accounting & POS Software",
    template: "%s | Falcon Swift",
  },
  description: "Falcon Swift (theaccounts.cloud) is the ultimate cloud POS billing, stock inventory, customer credit ledger (Khata), and double-entry accounting software for retail, grocery, tailors, restaurants, pharmacy, and showrooms in Pakistan and globally.",
  keywords: [
    "Falcon Swift",
    "theaccounts.cloud",
    "POS software Pakistan",
    "Retail POS billing software",
    "Karyana store billing software",
    "Tailor measurement software",
    "Restaurant KOT KDS software",
    "Pharmacy expiry billing app",
    "Double entry accounting software",
    "Customer Khata ledger software",
    "WhatsApp thermal receipts POS",
    "Cloud ERP Pakistan",
    "Billing software for shops"
  ],
  authors: [{ name: "Falcon Swift Engineering Team", url: "https://theaccounts.cloud" }],
  creator: "Falcon Swift",
  publisher: "Falcon Swift",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  ...(isFlame9Brand() ? {} : { manifest: "/manifest.json" }),
  icons: {
    icon: [
      { url: "/the-accounts-mark.png" },
      { url: "/favicon.ico" },
    ],
    shortcut: ["/the-accounts-mark.png"],
    apple: ["/the-accounts-mark.png"],
  },
  openGraph: {
    title: "Falcon Swift | #1 All-in-One Cloud ERP, Accounting & POS Software",
    description: "Run your entire business without paperwork! Fast POS checkout, customer credit ledger, tailor sizes, restaurant KDS, pharmacy batches, and WhatsApp thermal receipts.",
    url: "https://theaccounts.cloud",
    siteName: "Falcon Swift",
    images: [
      {
        url: "/images/theaccounts_pos_dashboard_monitor.png",
        width: 1200,
        height: 630,
        alt: "Falcon Swift Cloud ERP POS & Accounting Software",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Falcon Swift | #1 All-in-One Cloud ERP, Accounting & POS Software",
    description: "Cloud POS billing, stock inventory, customer credit ledger, and double-entry accounting for retail and service stores.",
    images: ["/images/theaccounts_pos_dashboard_monitor.png"],
    creator: "@FalconSwift",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Falcon Swift",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#4f46e5" },
    { media: "(prefers-color-scheme: dark)", color: "#312e81" },
  ],
};

const jsonLdSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      "@id": "https://theaccounts.cloud/#software",
      "name": "Falcon Swift",
      "url": "https://theaccounts.cloud",
      "applicationCategory": "BusinessApplication",
      "operatingSystem": "Web, Windows, macOS, Android, iOS",
      "offers": {
        "@type": "AggregateOffer",
        "priceCurrency": "PKR",
        "lowPrice": "0",
        "highPrice": "35000",
        "offerCount": "3"
      },
      "description": "All-in-One Cloud ERP, Double-Entry Accounting, Inventory & POS Software for Merchants and Retailers."
    },
    {
      "@type": "Organization",
      "@id": "https://theaccounts.cloud/#organization",
      "name": "Falcon Swift",
      "url": "https://theaccounts.cloud",
      "logo": "https://theaccounts.cloud/the-accounts-brand.png",
      "sameAs": [
        "https://facebook.com/FalconSwift",
        "https://twitter.com/FalconSwift"
      ]
    }
  ]
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      data-brand={isFlame9Brand() ? "flame9" : undefined}
      suppressHydrationWarning
    >
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdSchema) }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `if(typeof Element!=="undefined"&&Element.prototype.releasePointerCapture){const orig=Element.prototype.releasePointerCapture;Element.prototype.releasePointerCapture=function(id){try{if(!this.hasPointerCapture||this.hasPointerCapture(id)){orig.call(this,id);}}catch(e){}};}`,
          }}
        />
        {isFlame9Brand() ? (
          <script
            dangerouslySetInnerHTML={{
              __html: `(function(){try{if("serviceWorker"in navigator){navigator.serviceWorker.getRegistrations().then(function(r){r.forEach(function(x){x.unregister()})})}if(window.caches&&caches.keys){caches.keys().then(function(keys){keys.forEach(function(k){caches.delete(k)})})}}catch(e){}})();`,
            }}
          />
        ) : null}
      </head>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <LanguageProvider>
          <RegisterSW />
          {children}
          <Toaster position="top-center" />
          <AccountsAiAgentWidget />
        </LanguageProvider>
      </body>
    </html>
  );
}
