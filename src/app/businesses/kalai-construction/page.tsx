import { BusinessPage } from "@/components/business/BusinessPage";
import { ConstructionHero } from "@/components/business/ConstructionHero";
import { getBusiness } from "@/data/businesses";
import { pageMetadata } from "@/lib/seo";

const business = getBusiness("kalai-construction");

export const metadata = pageMetadata(business.name, business.description, business.href);

export default function KalaiConstructionPage() {
  return <BusinessPage slug={business.slug} hero={<ConstructionHero />} />;
}
