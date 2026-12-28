import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ShopView } from "@/components/eco/ShopView";
import type { Locale } from "@/i18n/routing";
import { getCategories, readShopQuery } from "@/lib/eco/catalog";
import { storePath } from "@/lib/eco/types";
import { pageMetadata } from "@/lib/seo";

async function findCategory(slug: string) {
  return (await getCategories()).find((category) => category.slug === slug) ?? null;
}

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates/category/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const category = await findCategory(slug);
  if (!category) return {};
  const name = locale === "ta" && category.name_ta ? category.name_ta : category.name_en;
  return pageMetadata(locale as Locale, name, category.description ?? name, storePath(`/category/${slug}`));
}

export default async function CategoryPage({ params, searchParams }: PageProps<"/[locale]/businesses/kalai-eco-plates/category/[slug]">) {
  const { slug } = await params;
  const category = await findCategory(slug);
  if (!category) notFound();
  const locale = await getLocale();
  const name = locale === "ta" && category.name_ta ? category.name_ta : category.name_en;
  return <ShopView path={storePath(`/category/${slug}`)} query={readShopQuery(await searchParams)} fixedCategory={slug} heading={name} />;
}
