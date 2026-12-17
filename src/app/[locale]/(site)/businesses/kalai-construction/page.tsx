import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BusinessPage } from "@/components/business/BusinessPage";
import { ConstructionHero } from "@/components/business/ConstructionHero";
import { getBusiness } from "@/data/businesses";
import type { Locale } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo";

const business = getBusiness("kalai-construction");

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-construction">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale });
  return pageMetadata(locale, business.name, t("business.kalai-construction.description"), "/businesses/kalai-construction");
}

export default function KalaiConstructionPage() {
  return <BusinessPage slug={business.slug} hero={<ConstructionHero />} />;
}
