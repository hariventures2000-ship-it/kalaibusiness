import { getTranslations } from "next-intl/server";
import { TripCard } from "@/components/TripCard";
import { Empty, PageTitle, Panel } from "@/components/ui";
import { requireDriver } from "@/lib/access";
import { getTrips, sortTrips } from "@/lib/trips";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("upcoming") };
}

/** Accepted trips that have not started, soonest first. */
export default async function UpcomingPage() {
  const account = await requireDriver();
  const t = await getTranslations("pages.upcoming");
  const { upcoming } = sortTrips(await getTrips());
  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      {upcoming.length === 0
        ? <Panel><Empty>{t("empty")}</Empty></Panel>
        : <div className="grid gap-5 lg:grid-cols-2">{upcoming.map((trip) => <TripCard key={trip.id} trip={trip} canOperate={account.canOperate} />)}</div>}
    </>
  );
}
