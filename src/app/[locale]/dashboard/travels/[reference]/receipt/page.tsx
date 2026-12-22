import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PrintButton } from "@/components/booking/BookingActions";
import { FareBreakdown } from "@/components/booking/FareBreakdown";
import { ButtonLink } from "@/components/ui/Button";
import { requireAccount } from "@/lib/auth";
import { getCompany } from "@/lib/content";
import { getBooking } from "@/lib/customer";
import { isBookingReference } from "@/lib/booking";
import { formatMoney } from "@/lib/money";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("booking.receipt"))("title"), robots: { index: false } };
}

/** A printable summary of the booking and the money received for it. */
export default async function ReceiptPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const { profile } = await requireAccount(`/dashboard/travels/${reference}/receipt`);
  const found = isBookingReference(reference) ? await getBooking(profile.id, reference) : null;
  if (!found) notFound();
  const { booking, payments, refunds, summary } = found;
  const t = await getTranslations("booking");
  const common = await getTranslations("common");
  const format = await getFormatter();
  const company = await getCompany();
  const dateTime = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  const locale = await getLocale();
  const money = (value: number) => formatMoney(locale, value);
  const rows = ([
    [t("receipt.customer"), booking.contact_name],
    [t("review.vehicle"), booking.vehicle_name],
    [t("journey.type"), t(`tripTypes.${booking.trip_type}`)],
    [t("review.route"), t("review.routeValue", { pickup: booking.pickup_location, drop: booking.drop_location })],
    [t("review.start"), dateTime(booking.starts_at)],
    [t("receipt.status"), t(`status.${booking.status}`)],
    [t("review.payment"), `${t(`payment.${booking.payment_method}`)} · ${t(`paymentStatus.${booking.payment_status}`)}`],
  ] as [string, ReactNode][]).filter(([, value]) => value);

  return (
    <article className="print-sheet mx-auto max-w-3xl">
      <div className="surface rounded-2xl p-6 sm:p-9 print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
          <div>
            <p className="card-title text-2xl">Kalai Travels</p>
            <p className="text-muted">Kalai Agency</p>
            {company.address && <p className="mt-1 max-w-[40ch] text-sm text-muted">{company.address}</p>}
          </div>
          <div className="text-right">
            <h1 className="text-sm font-normal text-muted">{t("receipt.title")}</h1>
            <p className="font-mono text-lg font-semibold">{booking.reference}</p>
            <p className="text-sm text-muted">{t("receipt.issued", { date: dateTime(new Date().toISOString()) })}</p>
          </div>
        </header>
        <dl className="divide-y divide-line">
          {rows.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[minmax(7rem,0.45fr)_1fr] gap-4 py-2.5">
              <dt className="text-muted">{label}</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <section className="mt-6 border-t border-line pt-5">
          <h2 className="mb-2 font-semibold">{t("fare.title")}</h2>
          <FareBreakdown fare={booking.estimate} finalFare={booking.final_fare} />
        </section>
        <section className="mt-6 border-t border-line pt-5">
          <h2 className="mb-2 font-semibold">{t("detail.payments")}</h2>
          {payments.length === 0 ? <p className="text-muted">{t("receipt.noPayments")}</p> : (
            <ul className="divide-y divide-line">
              {payments.map((payment) => (
                <li key={payment.id} className="flex justify-between gap-4 py-2">
                  <span>{t(`payment.${payment.method === "online" ? "online" : "cash"}`)} · {dateTime(payment.created_at)}{payment.provider_reference && <span className="block font-mono text-sm text-muted">{payment.provider_reference}</span>}</span>
                  <span className="tabular-nums">{money(payment.amount)}</span>
                </li>
              ))}
              {refunds.filter((refund) => refund.status === "processed").map((refund) => (
                <li key={refund.id} className="flex justify-between gap-4 py-2">
                  <span>{t("detail.refund")} · {dateTime(refund.created_at)}</span>
                  <span className="tabular-nums">−{money(refund.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 flex justify-between border-t border-line pt-3 text-lg font-semibold">
            <span>{t("receipt.netPaid")}</span>
            <span className="tabular-nums">{money(Number(summary.paid) - Number(summary.refunded))}</span>
          </p>
        </section>
        <p className="mt-6 text-sm text-muted">{t("receipt.note")}</p>
      </div>
      <div className="mt-6 flex flex-wrap gap-3 print:hidden">
        <PrintButton label={t("receipt.print")} />
        <ButtonLink href={`/dashboard/travels/${booking.reference}`} variant="glass" className="!min-h-11 !px-5 !py-2">{common("back")}</ButtonLink>
      </div>
    </article>
  );
}
