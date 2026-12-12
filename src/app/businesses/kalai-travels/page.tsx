import { BusinessPage } from "@/components/business/BusinessPage";
import { TravelHero } from "@/components/business/TravelHero";
import { getBusiness } from "@/data/businesses";
import { pageMetadata } from "@/lib/seo";

const business = getBusiness("kalai-travels");

export const metadata = pageMetadata(business.name, business.description, business.href);

export default function KalaiTravelsPage() {
  return <BusinessPage slug={business.slug} hero={<TravelHero />} />;
}
