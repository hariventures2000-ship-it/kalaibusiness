import { CarFront, CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PageTitle, Panel, StatusPill } from "@/components/account/Panel";
import { CancelBooking, PrintButton } from "@/components/booking/BookingActions";
import { FareBreakdown } from "@/components/booking/FareBreakdown";
import { ButtonLink } from "@/components/ui/Button";
import { requireAccount } from "@/lib/auth";
import { isCancellable } from "@/lib/booking";
import { getCompany } from "@/lib/content";
import { getBooking } from "@/lib/customer";

export async function generateMetadata({ params }: PageProps<"/[locale]/dashboard/travels/[reference]">): Promise<Metadata> {
  const { reference } = await params;
  return { title: (await getTranslations("booking.detail"))("title", { reference: reference.slice(0, 20) }) };
}

export default async function BookingPage({ params, searchParams }: PageProps<"/[locale]/dashboard/travels/[reference]">) {
  const { reference } = await params;
  const { profile } = await requireAccount(`/dashboard/travels/${reference}`);
  const found = /^KT-\d{6}-[0-9A-F]{6}$/.test(reference) ? await getBooking(profile.id, reference) : null;
  if (!found) notFound();

  const { booking, history, contact } = found;
  const t = await getTranslations("booking");
  const common = await getTranslations("common");
  const format = await getFormatter();
  const company = await getCompany();
  const isNew = (await searchParams).new === "1" && booking.status === "pending";
  const dateTime = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });

  const rows = ([
    [t("review.vehicle"), booking.vehicle_name],
    [t("journey.type"), t(`tripTypes.${booking.trip_type}`)],
    [t("review.route"), t("review.routeValue", { pickup: booking.pickup_location, drop: booking.drop_location })],
    [t("review.start"), dateTime(booking.starts_at)],
    [t(booking.trip_type === "one_way" ? "review.endEstimated" : "review.end"), dateTime(booking.ends_at)],
    [t("review.distance"), booking.distance_km && t("review.km", { count: booking.distance_km })],
    [t("review.passengers"), booking.passenger_count],
    [t("review.contact"), <>{booking.contact_name}<br />{booking.contact_phone}<br />{booking.contact_email}</>],
    [t("review.requirements"), booking.requirements],
    [t("review.payment"), `${t(`payment.${booking.payment_method}`)} · ${t(`paymentStatus.${booking.payment_status}`)}`],
    [t("detail.note"), booking.status_note],
  ] as [string, ReactNode][]).filter(([, value]) => Boolean(value));

  return (
    <article className="print-sheet">
      {isNew && (
        <p role="status" className="mb-6 flex items-start gap-3 rounded-2xl border border-[#7be8a4]/45 bg-[#7be8a4]/10 p-5 text-lg print:hidden">
          <CircleCheck aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-[#7be8a4]" />
          {t("detail.received", { reference: booking.reference })}
        </p>
      )}
      <p className="hidden text-lg font-semibold print:block">Kalai Agency · Kalai Travels</p>
      <PageTitle
        title={t("detail.title", { reference: booking.reference })}
        text={t("detail.booked", { date: dateTime(booking.created_at) })}
        action={<StatusPill status={booking.status}>{t(`status.${booking.status}`)}</StatusPill>}
      />
      <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr] print:grid-cols-1">
        <Panel>
          <dl className="divide-y divide-line">
            {rows.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[minmax(6.5rem,0.5fr)_1fr] gap-4 py-2.5">
                <dt className="text-muted">{label}</dt>
                <dd className="min-w-0 break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        <div className="grid content-start gap-6">
          <Panel title={t(booking.estimated_total === null && booking.final_fare === null ? "fare.manualTitle" : "fare.title")}>
            <FareBreakdown fare={booking.estimate} finalFare={booking.final_fare} />
          </Panel>
          {isCancellable(booking.status) || booking.status === "trip_started" ? (
            <Panel title={t("detail.driver")}>
              {contact ? (
                <dl className="space-y-2">
                  <div className="flex items-center gap-3 font-semibold"><CarFront aria-hidden="true" className="size-5 text-cyan" /> {contact.vehicle_name}</div>
                  {([
                    [t("detail.registration"), contact.registration_number],
                    [t("detail.driverName"), contact.driver_name],
                    [t("detail.driverPhone"), contact.driver_phone && <a href={`tel:${contact.driver_phone.replace(/[^\d+]/g, "")}`} className="text-cyan underline underline-offset-4">{contact.driver_phone}</a>],
                  ] as [string, ReactNode][]).filter(([, value]) => value).map(([label, value]) => (
                    <div key={label} className="flex flex-wrap justify-between gap-x-4"><dt className="text-muted">{label}</dt><dd>{value}</dd></div>
                  ))}
                </dl>
              ) : <p className="text-muted">{t("detail.driverPending")}</p>}
            </Panel>
          ) : null}
          <Panel title={t("detail.timeline")} className="print:hidden">
            <ol className="space-y-4 border-l-2 border-line pl-5">
              {history.map(({ id, status, created_at }, index) => (
                <li key={id} className="relative">
                  <span aria-hidden="true" className={`absolute top-1.5 -left-[1.72rem] size-3 rounded-full ${index === history.length - 1 ? "bg-cyan" : "bg-[#6b7194]"}`} />
                  <p className="font-medium">{t(`status.${status}`)}</p>
                  <p className="text-[0.95rem] text-muted"><time dateTime={created_at}>{dateTime(created_at)}</time></p>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-3 print:hidden">
        <PrintButton />
        {isCancellable(booking.status) && <CancelBooking bookingId={booking.id} cutoffHours={company.cancellationCutoffHours} />}
        <ButtonLink href="/dashboard/travels" variant="glass" className="!min-h-11 !px-5 !py-2">{common("back")}</ButtonLink>
      </div>
      <p className="mt-6 text-muted print:hidden">
        {t("detail.support")}{" "}
        <a href={company.links.tel ?? company.links.mail ?? undefined} className="font-semibold text-cyan">{company.phone ?? company.email ?? ""}</a>
        {!company.phone && !company.email && <ButtonLink href="/dashboard/help" variant="glass" className="!min-h-11 !px-5 !py-2">{common("contactUs")}</ButtonLink>}
      </p>
    </article>
  );
}
