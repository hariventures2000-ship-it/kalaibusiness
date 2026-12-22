import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EnquiryHistory } from "@/components/account/EnquiryHistory";
import { PageTitle, Panel } from "@/components/account/Panel";
import { BookingTable, FilterTabs, SearchForm } from "@/components/account/Widgets";
import { ButtonLink } from "@/components/ui/Button";
import { requireAccount } from "@/lib/auth";
import { bookingGroups, type BookingGroup } from "@/lib/booking";
import { getBookingCounts, getBookings, getEnquiries } from "@/lib/customer";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("dashboard.nav"))("bookings") };
}

const groupNames = ["all", ...Object.keys(bookingGroups)] as ("all" | BookingGroup)[];

/** Every booking across the businesses: trips, and requests to Eco Plates and Construction. */
export default async function BookingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { profile } = await requireAccount("/dashboard/bookings");
  const query = await searchParams;
  const group = groupNames.find((name) => name === query.group) ?? "all";
  const search = typeof query.q === "string" ? query.q.slice(0, 60) : "";
  const t = await getTranslations("dashboard");
  const [bookings, counts, requests] = await Promise.all([
    getBookings(profile.id, { group, search, limit: 100 }),
    getBookingCounts(profile.id),
    getEnquiries(profile.id),
  ]);
  const others = requests.filter((item) => item.business_slug !== "kalai-travels");
  const total: Record<string, number> = { all: counts.total, ...counts };

  return (
    <>
      <PageTitle title={t("bookings.title")} text={t("bookings.text")} action={<ButtonLink href="/dashboard/travels/book" className="!min-h-11 !px-5 !py-2">{t("overview.bookVehicle")}</ButtonLink>} />
      <Panel>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <FilterTabs
            label={t("bookings.filters")}
            current={group}
            path="/dashboard/bookings"
            extra={search ? { q: search } : {}}
            options={groupNames.map((name) => ({ value: name, label: t(`bookings.groups.${name}`), count: total[name] }))}
          />
          <SearchForm action="" value={search} keep={group === "all" ? {} : { group }} />
        </div>
        <BookingTable bookings={bookings} empty={search || group !== "all" ? t("bookings.noMatch") : t("overview.bookingsEmpty")} />
      </Panel>
      <section id="requests" className="mt-6 scroll-mt-24">
        <Panel title={t("bookings.requests")}>
          <EnquiryHistory enquiries={others} />
        </Panel>
      </section>
    </>
  );
}
