import type { MetadataRoute } from "next";
import { businesses } from "@/data/businesses";
import { routing } from "@/i18n/routing";
import { languageAlternates, siteUrl } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["/", "/about", ...businesses.map(({ href }) => href), "/contact", "/privacy-policy", "/terms"];
  return paths.flatMap((path) => {
    const languages = Object.fromEntries(Object.entries(languageAlternates(path)).map(([code, url]) => [code, siteUrl + url]));
    return routing.locales.map((locale) => ({ url: languages[locale], alternates: { languages } }));
  });
}
