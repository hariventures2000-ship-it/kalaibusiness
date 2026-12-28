import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ShopView } from "@/components/eco/ShopView";
import type { Locale } from "@/i18n/routing";
import { readShopQuery } from "@/lib/eco/catalog";
import { storePath } from "@/lib/eco/types";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params, searchParams }: PageProps<"/[locale]/businesses/kalai-eco-plates/shop">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "eco.shop" });
  const meta = pageMetadata(locale, t("title"), t("description"), storePath("/shop"));
  // Searches and filtered lists are not separate pages for search engines.
  return Object.keys(await searchParams).length ? { ...meta, robots: { index: false, follow: true } } : meta;
}

export default async function ShopPage({ searchParams }: PageProps<"/[locale]/businesses/kalai-eco-plates/shop">) {
  const t = await getTranslations("eco.shop");
  return <ShopView path={storePath("/shop")} query={readShopQuery(await searchParams)} heading={t("title")} />;
}
