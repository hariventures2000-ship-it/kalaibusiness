import type { Metadata } from "next";
import { routing, type Locale } from "@/i18n/routing";

const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL || (vercelHost ? `https://${vercelHost}` : "http://localhost:3000")
).replace(/\/$/, "");

/** The same page in each language, for search engines. */
export const languageAlternates = (path: string) => ({
  ...Object.fromEntries(routing.locales.map((locale) => [locale, `/${locale}${path === "/" ? "" : path}`])),
  "x-default": `/${routing.defaultLocale}${path === "/" ? "" : path}`,
});

/** Title, description, canonical address, languages, and sharing details for one page. */
export function pageMetadata(locale: Locale, title: string, description: string, path: string): Metadata {
  const url = `/${locale}${path === "/" ? "" : path}`;
  return {
    title,
    description,
    alternates: { canonical: url, languages: languageAlternates(path) },
    openGraph: {
      title, description, url, siteName: "Kalai Agency", type: "website",
      locale: locale === "ta" ? "ta_IN" : "en_IN", images: ["/opengraph-image"],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
  };
}
