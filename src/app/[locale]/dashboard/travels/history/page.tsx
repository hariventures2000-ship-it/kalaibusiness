import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTitle, Panel } from "@/components/account/Panel";
import { BookingTable, FilterTabs, SearchForm } from "@/components/account/Widgets";
import { requireAccount } from "@/lib/auth";
import { bookingGroups } from "@/lib/booking";
import { getBookingCounts, getBookings } from "@/lib/customer";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("travel.nav"))("history") };
}

/** Finished trips: completed, cancelled, and declined. */
export default async function TravelHistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { profile } = await requireAccount("/dashboard/travels/history");
  const query = await searchParams;
  const group = query.group === "completed" ? "completed" : query.group === "cancelled" ? "cancelled" : "all";
  const search = typeof query.q === "string" ? query.q.slice(0, 60) : "";
  const t = await getTranslations("travel");
  const dashboard = await getTranslations("dashboard.bookings");
  const statuses = group === "all" ? [...bookingGroups.completed, ...bookingGroups.cancelled] : bookingGroups[group];
  const [bookings, counts] = await Promise.all([getBookings(profile.id, { statuses, search, limit: 100 }), getBookingCounts(profile.id)]);
  return (
    <>
      <PageTitle title={t("history.title")} text={t("history.text")} />
      <Panel>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <FilterTabs
            label={dashboard("filters")}
            current={group}
            path="/dashboard/travels/history"
            extra={search ? { q: search } : {}}
            options={[
              { value: "all", label: dashboard("groups.all"), count: counts.completed + counts.cancelled },
              { value: "completed", label: dashboard("groups.completed"), count: counts.completed },
              { value: "cancelled", label: dashboard("groups.cancelled"), count: counts.cancelled },
            ]}
          />
          <SearchForm action="" value={search} keep={group === "all" ? {} : { group }} />
        </div>
        <BookingTable bookings={bookings} empty={search ? dashboard("noMatch") : t("history.empty")} />
      </Panel>
    </>
  );
}
