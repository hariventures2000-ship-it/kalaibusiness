import { getTranslations } from "next-intl/server";
import { TripCard } from "@/components/TripCard";
import { Empty, PageTitle, Panel } from "@/components/ui";
import { requireDriver } from "@/lib/access";
import { getTrips, sortTrips } from "@/lib/trips";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("assignments") };
}

/** Trips staff have given this driver that still need an answer. */
export default async function AssignmentsPage({ searchParams }: PageProps<"/assignments">) {
  const { declined } = await searchParams;
  const account = await requireDriver();
  const t = await getTranslations("pages.assignments");
  const trip = await getTranslations("trip");
  const { awaiting } = sortTrips(await getTrips());
  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      {declined === "1" && <p role="status" className="mb-5 rounded-xl border border-line bg-white/5 px-4 py-3">{trip("declined")}</p>}
      {awaiting.length === 0
        ? <Panel><Empty>{t("empty")}</Empty></Panel>
        : <div className="grid gap-5">{awaiting.map((trip) => <TripCard key={trip.id} trip={trip} full canOperate={account.canOperate} />)}</div>}
    </>
  );
}
