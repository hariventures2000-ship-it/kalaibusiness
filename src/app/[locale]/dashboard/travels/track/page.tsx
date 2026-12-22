import { ArrowRight, MapPinned } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Empty, PageTitle, Panel, StatusPill } from "@/components/account/Panel";
import { SiteLink } from "@/components/ui/SiteLink";
import { requireAccount } from "@/lib/auth";
import { bookingGroups } from "@/lib/booking";
import { getBookings } from "@/lib/customer";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("travel.nav"))("track") };
}

export default async function TrackPage() {
  const { profile } = await requireAccount("/dashboard/travels/track");
  const t = await getTranslations("travel.track");
  const booking = await getTranslations("booking");
  const format = await getFormatter();
  const [active, soon] = await Promise.all([
    getBookings(profile.id, { group: "active", limit: 10 }),
    getBookings(profile.id, { statuses: ["vehicle_assigned", "driver_assigned", "driver_accepted"], limit: 10, group: "upcoming" }),
  ]);
  const row = (trip: (typeof active)[number], live: boolean) => (
    <li key={trip.id}>
      <SiteLink href={`/dashboard/travels/${trip.reference}/track`} className={`flex flex-wrap items-center gap-4 rounded-xl border p-4 transition-colors ${live ? "border-cyan/40 bg-cyan/8 hover:bg-cyan/12" : "border-line bg-black/15 hover:border-white/25"}`}>
        <MapPinned aria-hidden="true" className={`size-6 ${live ? "text-cyan" : "text-muted"}`} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 font-semibold">{trip.reference} <StatusPill status={trip.status}>{booking(`status.${trip.status}`)}</StatusPill></span>
          <span className="mt-0.5 block break-words text-muted">{trip.pickup_location} → {trip.drop_location}</span>
          <span className="block text-sm text-muted">{format.dateTime(new Date(trip.starts_at), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</span>
        </span>
        <span className="inline-flex items-center gap-2 font-semibold text-cyan">{t("open")} <ArrowRight aria-hidden="true" className="size-4" /></span>
      </SiteLink>
    </li>
  );
  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      <Panel title={t("live")}>
        {active.length === 0 ? <Empty>{t("none")}</Empty> : <ul className="grid gap-3">{active.map((trip) => row(trip, true))}</ul>}
      </Panel>
      {soon.length > 0 && (
        <Panel title={t("upcoming")} className="mt-5">
          <ul className="grid gap-3">{soon.filter((trip) => !(bookingGroups.active as readonly string[]).includes(trip.status)).map((trip) => row(trip, false))}</ul>
        </Panel>
      )}
    </>
  );
}
