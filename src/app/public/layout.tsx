import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Digital Menu",
  description: "Restaurant menu — prices for reference. Order at the counter.",
  robots: { index: false, follow: false },
};

/** Guest QR pages — no dashboard chrome. */
export default function PublicGuestLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-stone-50 text-slate-900 public-guest-shell">
      {children}
    </div>
  );
}