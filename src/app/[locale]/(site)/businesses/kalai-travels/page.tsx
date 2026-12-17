import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BusinessPage } from "@/components/business/BusinessPage";
import { TravelHero } from "@/components/business/TravelHero";
import { getBusiness } from "@/data/businesses";
import type { Locale } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo";

const business = getBusiness("kalai-travels");

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-travels">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale });
  return pageMetadata(locale, business.name, t("business.kalai-travels.description"), "/businesses/kalai-travels");
}

export default function KalaiTravelsPage() {
  return <BusinessPage slug={business.slug} hero={<TravelHero />} />;
}
