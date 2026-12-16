import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { publicAppUrl } from "@/lib/config";
import "./globals.css";
import "./product.css";
import "./research-product.css";
import "./firmquarry-public.css";
import "./firmquarry-refinement.css";

export const metadata: Metadata = {
  metadataBase: new URL(publicAppUrl()),
  alternates: { canonical: "./" },
  title: {
    default: "FirmQuarry — Business change intelligence, nationwide",
    template: "%s | FirmQuarry",
  },
  description:
    "Track businesses opening, growing, moving, shrinking, and closing across the United States using source-backed public data.",
  robots: { index: process.env.VERCEL_ENV !== "preview", follow: true },
  openGraph: { type: "website", siteName: "FirmQuarry", url: "./", images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "FirmQuarry company intelligence" }] },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <SiteShell>{children}</SiteShell>
      </body>
    </html>
  );
}
