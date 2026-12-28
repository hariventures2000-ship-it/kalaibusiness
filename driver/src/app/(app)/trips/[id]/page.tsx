import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { TripCard } from "@/components/TripCard";
import { PageTitle } from "@/components/ui";
import { requireDriver } from "@/lib/access";
import { getTrips } from "@/lib/trips";

export async function generateMetadata() {
  return { title: (await getTranslations("pages.trip"))("title") };
}

/** One of the driver's own trips. Any other trip is not found: the database returns only theirs. */
export default async function TripPage({ params }: PageProps<"/trips/[id]">) {
  const { id } = await params;
  const account = await requireDriver();
  const t = await getTranslations("pages.trip");
  const trips = await getTrips();
  const trip = trips.find((item) => item.id === id);
  if (!trip) notFound();
  return (
    <>
      <PageTitle title={t("title")} text={trip.reference} />
      <TripCard trip={trip} full canOperate={account.canOperate} />
    </>
  );
}
