import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { Archivo, Noto_Sans_Tamil } from "next/font/google";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import "lenis/dist/lenis.css";
import "../globals.css";
import { Navbar } from "@/components/Navbar";
import { Providers } from "@/components/Providers";
import { ScrollProgress } from "@/components/ScrollProgress";
import { businesses } from "@/data/businesses";
import { clientMessages } from "@/i18n/client-messages";
import { routing } from "@/i18n/routing";
import { getCompany } from "@/lib/content";
import { siteUrl } from "@/lib/seo";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });
// Only downloaded when Tamil letters are on the page.
const tamil = Noto_Sans_Tamil({ subsets: ["tamil"], variable: "--font-tamil", display: "swap", preload: false });

export const viewport: Viewport = { themeColor: "#0a0d1f", colorScheme: "dark light" };

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale, namespace: "meta" });
  return {
    metadataBase: new URL(siteUrl),
    title: { default: t("homeTitle"), template: "%s | Kalai Agency" },
    description: t("homeDescription"),
    applicationName: "Kalai Agency",
    formatDetection: { telephone: false, email: false, address: false },
  };
}

export default async function RootLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  // Reading the nonce also makes every page render per request, which the security policy needs.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // Only decides which label the menu shows. Protected pages verify the session themselves.
  const cookieStore = await cookies();
  const isSignedIn = cookieStore.getAll().some(({ name }) => /^sb-.*-auth-token(\.\d+)?$/.test(name));
  // Light or dark, chosen with the switch in the menu (ThemeToggle). The site's own design is dark.
  const theme = cookieStore.get("theme")?.value === "light" ? "light" : "dark";
  const [t, messages, company] = await Promise.all([getTranslations("common"), getMessages(), getCompany()]);

  const organization = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: company.name,
    url: siteUrl,
    ...(company.phone && { telephone: company.phone }),
    ...(company.email && { email: company.email }),
    ...(company.address && { address: company.address }),
    department: businesses.map(({ name, href }) => ({ "@type": "Organization", name, url: `${siteUrl}/${locale}${href}` })),
  };

  return (
    <html lang={locale} data-theme={theme} className={`${archivo.variable} ${tamil.variable}`}>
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
        <NextIntlClientProvider messages={clientMessages(messages)}>
          <Providers>
            <a
              href="#main"
              className="fixed top-3 left-3 z-[70] -translate-y-24 rounded-full bg-white px-5 py-3 font-semibold text-navy transition-transform focus:translate-y-0"
            >
              {t("skip")}
            </a>
            <ScrollProgress />
            <Suspense>
              <Navbar isSignedIn={isSignedIn} />
            </Suspense>
            <main id="page">
              <div id="main" tabIndex={-1} className="outline-none">
                {children}
              </div>
            </main>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
