import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTitle, Panel } from "@/components/account/Panel";
import { BookingTable, FilterTabs, SearchForm } from "@/components/account/Widgets";
import { ButtonLink } from "@/components/ui/Button";
import { requireAccount } from "@/lib/auth";
import { bookingGroups } from "@/lib/booking";
import { getBookingCounts, getBookings } from "@/lib/customer";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("travel.nav"))("bookings") };
}

/** Trips that have not finished yet. */
export default async function TravelBookingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { profile } = await requireAccount("/dashboard/travels/bookings");
  const query = await searchParams;
  const group = query.group === "active" ? "active" : query.group === "upcoming" ? "upcoming" : "all";
  const search = typeof query.q === "string" ? query.q.slice(0, 60) : "";
  const t = await getTranslations("travel");
  const dashboard = await getTranslations("dashboard.bookings");
  const statuses = group === "all" ? [...bookingGroups.upcoming, ...bookingGroups.active] : bookingGroups[group];
  const [bookings, counts] = await Promise.all([
    getBookings(profile.id, { statuses, search, limit: 100, group: group === "all" ? "upcoming" : group }),
    getBookingCounts(profile.id),
  ]);
  return (
    <>
      <PageTitle title={t("bookings.title")} text={t("bookings.text")} action={<ButtonLink href="/dashboard/travels/book" className="!min-h-11 !px-5 !py-2">{t("nav.book")}</ButtonLink>} />
      <Panel>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <FilterTabs
            label={dashboard("filters")}
            current={group}
            path="/dashboard/travels/bookings"
            extra={search ? { q: search } : {}}
            options={[
              { value: "all", label: dashboard("groups.all"), count: counts.upcoming + counts.active },
              { value: "upcoming", label: dashboard("groups.upcoming"), count: counts.upcoming },
              { value: "active", label: dashboard("groups.active"), count: counts.active },
            ]}
          />
          <SearchForm action="" value={search} keep={group === "all" ? {} : { group }} />
        </div>
        <BookingTable bookings={bookings} empty={search ? dashboard("noMatch") : t("bookings.empty")} />
      </Panel>
    </>
  );
}
