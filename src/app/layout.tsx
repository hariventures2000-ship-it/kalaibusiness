import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import "lenis/dist/lenis.css";
import "./globals.css";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { Providers } from "@/components/Providers";
import { ScrollProgress } from "@/components/ScrollProgress";
import { businesses } from "@/data/businesses";
import { company } from "@/data/company";
import { siteUrl } from "@/lib/seo";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "Kalai Agency | Travel, Eco Plates & Construction", template: "%s | Kalai Agency" },
  description:
    "Kalai Agency brings together Kalai Travels, Kalai Eco Plates, and Kalai Construction under one trusted name.",
  applicationName: "Kalai Agency",
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = { themeColor: "#0a0d1f", colorScheme: "dark" };

const organization = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: company.name,
  url: siteUrl,
  ...(company.phone && { telephone: company.phone }),
  ...(company.email && { email: company.email }),
  ...(company.address && { address: company.address }),
  department: businesses.map(({ name, href, description }) => ({
    "@type": "Organization",
    name,
    url: `${siteUrl}${href}`,
    description,
  })),
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Reading the nonce also makes every page render per request, which the security policy needs.
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html lang="en" className={archivo.variable}>
      <body>
        {/* Content that animates in must still be readable when JavaScript is unavailable. */}
        <noscript>
          <style nonce={nonce}>{`[style*="opacity"],[style*="transform"]{opacity:1!important;transform:none!important}`}</style>
        </noscript>
        <script
          type="application/ld+json"
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organization).replace(/</g, "\\u003c") }}
        />
        <Providers>
          <a
            href="#main"
            className="fixed top-3 left-3 z-[70] -translate-y-24 rounded-full bg-white px-5 py-3 font-semibold text-navy transition-transform focus:translate-y-0"
          >
            Skip to content
          </a>
          <ScrollProgress />
          <Navbar />
          <div id="page">
            <main id="main" tabIndex={-1} className="outline-none">
              {children}
            </main>
            <Footer />
          </div>
        </Providers>
      </body>
    </html>
  );
}
