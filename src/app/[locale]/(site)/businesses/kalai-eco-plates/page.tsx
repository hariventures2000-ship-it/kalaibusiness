import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BusinessPage } from "@/components/business/BusinessPage";
import { EcoHero } from "@/components/business/EcoHero";
import { getBusiness } from "@/data/businesses";
import type { Locale } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo";

const business = getBusiness("kalai-eco-plates");

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale });
  return pageMetadata(locale, business.name, t("business.kalai-eco-plates.description"), "/businesses/kalai-eco-plates");
}

export default function KalaiEcoPlatesPage() {
  return <BusinessPage slug={business.slug} hero={<EcoHero />} />;
}
