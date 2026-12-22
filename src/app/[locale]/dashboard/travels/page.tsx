import { ArrowRight, CalendarCheck, CalendarClock, CarFront, CircleSlash, Route, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTitle, Panel, StatusPill } from "@/components/account/Panel";
import { BookingTable, MoreLink, StatCard } from "@/components/account/Widgets";
import { ButtonLink } from "@/components/ui/Button";
import { SiteLink } from "@/components/ui/SiteLink";
import { requireAccount } from "@/lib/auth";
import { getBookingCounts, getBookings } from "@/lib/customer";

export const metadata: Metadata = { title: "Kalai Travels" };

export default async function TravelsPage() {
  const { profile } = await requireAccount("/dashboard/travels");
  const t = await getTranslations("travel");
  const booking = await getTranslations("booking");
  const dashboard = await getTranslations("dashboard");
  const [counts, recent, active] = await Promise.all([
    getBookingCounts(profile.id),
    getBookings(profile.id, 6),
    getBookings(profile.id, { group: "active", limit: 3 }),
  ]);

  return (
    <>
      <PageTitle title={t("overview.title")} text={t("overview.text")} action={<ButtonLink href="/dashboard/travels/book" className="!min-h-11 !px-5 !py-2">{booking("book")}</ButtonLink>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-5">
        <StatCard icon={Route} label={t("overview.stats.total")} value={counts.total} tone="violet" href="/dashboard/bookings" />
        <StatCard icon={CalendarClock} label={t("overview.stats.upcoming")} value={counts.upcoming} tone="cyan" href="/dashboard/travels/bookings" />
        <StatCard icon={CalendarCheck} label={t("overview.stats.completed")} value={counts.completed} tone="green" href="/dashboard/travels/history" />
        <StatCard icon={CircleSlash} label={t("overview.stats.cancelled")} value={counts.cancelled} tone="rose" href="/dashboard/travels/history?group=cancelled" />
        <StatCard icon={Wallet} label={t("overview.stats.pendingPayments")} value={counts.awaitingPayment} tone="amber" href="/dashboard/travels/bookings" />
      </div>

      <Panel title={t("overview.activeTrip")} className="mt-5">
        {active.length === 0 ? <p className="text-muted">{t("overview.noActive")}</p> : (
          <ul className="grid gap-3">
            {active.map((trip) => (
              <li key={trip.id}>
                <SiteLink href={`/dashboard/travels/${trip.reference}/track`} className="flex flex-wrap items-center gap-4 rounded-xl border border-cyan/35 bg-cyan/8 p-4 transition-colors hover:bg-cyan/12">
                  <span className="relative grid size-11 place-items-center rounded-xl bg-cyan/20 text-cyan">
                    <CarFront aria-hidden="true" className="size-5" />
                    <span aria-hidden="true" className="absolute -top-1 -right-1 size-3 animate-ping rounded-full bg-cyan" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">{trip.reference} <StatusPill status={trip.status}>{booking(`status.${trip.status}`)}</StatusPill></span>
                    <span className="mt-0.5 block break-words text-muted">{trip.pickup_location} → {trip.drop_location}</span>
                  </span>
                  <span className="inline-flex items-center gap-2 font-semibold text-cyan">{t("overview.trackNow")} <ArrowRight aria-hidden="true" className="size-4" /></span>
                </SiteLink>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={t("overview.recent")} className="mt-5" action={counts.total > 0 && <MoreLink href="/dashboard/bookings">{dashboard("viewAll")}</MoreLink>}>
        <BookingTable bookings={recent} empty={t("overview.empty")} />
      </Panel>
    </>
  );
}
