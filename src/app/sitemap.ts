import type { MetadataRoute } from "next";
import { businesses } from "@/data/businesses";
import { routing } from "@/i18n/routing";
import { storePath } from "@/lib/eco/types";
import { languageAlternates, siteUrl } from "@/lib/seo";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createPublicClient } from "@/lib/supabase/server";

/** Published store categories and products, so search engines can find each one. */
async function storePaths(): Promise<{ path: string; modified?: string }[]> {
  if (!isSupabaseConfigured) return [];
  const client = createPublicClient();
  const [categories, products] = await Promise.all([
    client.from("eco_categories").select("slug, updated_at").limit(500),
    client.from("eco_products").select("slug, updated_at").eq("status", "published").limit(5000),
  ]);
  return [
    ...(categories.data ?? []).map((row) => ({ path: storePath(`/category/${row.slug}`), modified: row.updated_at })),
    ...(products.data ?? []).map((row) => ({ path: storePath(`/product/${row.slug}`), modified: row.updated_at })),
  ];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = ["/", "/about", ...businesses.map(({ href }) => href), "/contact", "/privacy-policy", "/terms",
    ...["/shop", "/categories", "/offers", "/bulk-orders", "/about", "/contact", "/faq", "/shipping-policy", "/returns"].map((path) => storePath(path))];
  const entries = [...[...new Set(pages)].map((path) => ({ path, modified: undefined as string | undefined })), ...(await storePaths())];
  return entries.flatMap(({ path, modified }) => {
    const languages = Object.fromEntries(Object.entries(languageAlternates(path)).map(([code, url]) => [code, siteUrl + url]));
    return routing.locales.map((locale) => ({ url: languages[locale], alternates: { languages }, ...(modified && { lastModified: modified }) }));
  });
}
