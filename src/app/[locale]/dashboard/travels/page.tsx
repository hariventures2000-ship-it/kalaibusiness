import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { EnquiryHistory } from "@/components/account/EnquiryHistory";
import { Empty, PageTitle, Panel, StatusPill } from "@/components/account/Panel";
import { ButtonLink } from "@/components/ui/Button";
import { SiteLink } from "@/components/ui/SiteLink";
import { requireAccount } from "@/lib/auth";
import { getBookings, getEnquiries } from "@/lib/customer";

export const metadata: Metadata = { title: "Kalai Travels" };

export default async function TravelsPage() {
  const { profile } = await requireAccount("/dashboard/travels");
  const t = await getTranslations("booking");
  const dashboard = await getTranslations("dashboard");
  const format = await getFormatter();
  const [bookings, enquiries] = await Promise.all([getBookings(profile.id), getEnquiries(profile.id, "kalai-travels")]);
  const book = <ButtonLink href="/dashboard/travels/book">{t("book")}</ButtonLink>;

  return (
    <>
      <PageTitle title={t("title")} text={dashboard("cards.kalai-travels")} action={book} />
      <Panel title={t("history")}>
        {bookings.length === 0 ? <Empty action={book}>{t("historyEmpty")}</Empty> : (
          <ul className="divide-y divide-line">
            {bookings.map((booking) => (
              <li key={booking.id}>
                <SiteLink href={`/dashboard/travels/${booking.reference}`} className="group flex flex-wrap items-start justify-between gap-x-5 gap-y-2 py-4">
                  <span className="min-w-0">
                    <span className="block font-semibold break-words group-hover:text-cyan">
                      {t("review.routeValue", { pickup: booking.pickup_location, drop: booking.drop_location })}
                    </span>
                    <span className="mt-0.5 block text-[0.95rem] text-muted">
                      {booking.vehicle_name} · {format.dateTime(new Date(booking.starts_at), { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                    <span className="block text-[0.95rem] text-muted">{booking.reference}</span>
                  </span>
                  <StatusPill status={booking.status}>{t(`status.${booking.status}`)}</StatusPill>
                </SiteLink>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {enquiries.length > 0 && (
        <Panel title={dashboard("module.history")} className="mt-6">
          <EnquiryHistory enquiries={enquiries} />
        </Panel>
      )}
    </>
  );
}
