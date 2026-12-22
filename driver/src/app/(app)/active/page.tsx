import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { TripCard } from "@/components/TripCard";
import { Empty, PageTitle, Panel } from "@/components/ui";
import { requireDriver } from "@/lib/access";
import { getSettings } from "@/lib/settings";
import { getTrips, sortTrips } from "@/lib/trips";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("active") };
}

/** The trip under way, with large buttons for each step and location sharing. */
export default async function ActivePage() {
  const account = await requireDriver();
  const t = await getTranslations("pages.active");
  const [{ active }, settings] = await Promise.all([getTrips().then((trips) => sortTrips(trips)), getSettings()]);
  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      {active
        ? <TripCard trip={active} full canOperate={account.canOperate} locationEvery={settings.locationEvery} />
        : <Panel><Empty>{t("empty")}</Empty><Link href="/upcoming" className="button button-quiet mt-4">{t("seeUpcoming")}</Link></Panel>}
    </>
  );
}
