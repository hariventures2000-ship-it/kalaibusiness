import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { TripCard } from "@/components/TripCard";
import { Empty, PageTitle, Panel } from "@/components/ui";
import { requireDriver } from "@/lib/access";
import { getTrips, sortTrips } from "@/lib/trips";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("active") };
}

/** The trip under way, with large buttons for each step. Location is sent by the duty panel. */
export default async function ActivePage() {
  const account = await requireDriver();
  const t = await getTranslations("pages.active");
  const { active } = sortTrips(await getTrips());
  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      {active
        ? <TripCard trip={active} full canOperate={account.canOperate} />
        : <Panel><Empty>{t("empty")}</Empty><Link href="/upcoming" className="button button-quiet mt-4">{t("seeUpcoming")}</Link></Panel>}
    </>
  );
}
