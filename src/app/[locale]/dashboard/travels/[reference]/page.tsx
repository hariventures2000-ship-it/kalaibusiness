import { CarFront, CircleCheck, MapPinned, Receipt, UserRound } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PageTitle, Panel, StatusPill } from "@/components/account/Panel";
import { CancelBooking, PayButton } from "@/components/booking/BookingActions";
import { FareBreakdown } from "@/components/booking/FareBreakdown";
import { ButtonLink } from "@/components/ui/Button";
import { requireAccount } from "@/lib/auth";
import { chargedLegsSince, distanceBasis, isTrackable, isBookingReference } from "@/lib/booking";
import { getCompany } from "@/lib/content";
import { getBooking } from "@/lib/customer";
import { formatMoney } from "@/lib/money";
import { isRazorpayConfigured } from "@/lib/razorpay";


export async function generateMetadata({ params }: { params: Promise<{ reference: string }> }): Promise<Metadata> {
  const { reference } = await params;
  return { title: (await getTranslations("booking.detail"))("title", { reference: reference.slice(0, 20) }) };
}

export default async function BookingPage({ params, searchParams }: { params: Promise<{ reference: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { reference } = await params;
  const { profile } = await requireAccount(`/dashboard/travels/${reference}`);
  const found = isBookingReference(reference) ? await getBooking(profile.id, reference) : null;
  if (!found) notFound();

  const { booking, history, contact, payments, refunds, summary, cancellation } = found;
  const t = await getTranslations("booking");
  const common = await getTranslations("common");
  const format = await getFormatter();
  const company = await getCompany();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const query = await searchParams;
  const isNew = query.new === "1";
  // Shown only when the database has the payment, never on the browser's word.
  const justPaid = query.paid === "1" && payments.some((payment) => payment.method === "online");
  const dateTime = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  const locale = await getLocale();
  const money = (value: number) => formatMoney(locale, value);
  const due = summary.due_online == null ? 0 : Number(summary.due_online);
  const canPay = due > 0 && isRazorpayConfigured && company.onlinePaymentEnabled && booking.payment_method === "online";
  // Says what the amount is for, using the same rule as the database: an advance until staff confirm, then the balance.
  const price = booking.final_fare ?? booking.estimated_total;
  const paid = Number(summary.paid) - Number(summary.refunded);
  const isAdvance = company.paymentPolicy === "advance" && ["pending", "awaiting_payment", "payment_failed"].includes(booking.status);
  const payNote = due <= 0 || price == null ? null
    : isAdvance ? t("pay.advanceNote", { percent: company.advancePercent, total: money(Number(price)), rest: money(Math.max(0, Number(price) - Number(summary.paid) - due)) })
    : paid > 0 ? t("pay.balanceNote", { paid: money(paid) }) : null;
  const oneWay = booking.trip_type === "one_way" || booking.trip_type === "airport";
  // Only bookings made under the current rule say how the distance was charged.
  const basis = new Date(booking.created_at) >= new Date(chargedLegsSince(booking.trip_type)) ? distanceBasis(booking.trip_type) : null;

  const rows = ([
    [t("review.vehicle"), booking.vehicle_name],
    [t("journey.type"), t(`tripTypes.${booking.trip_type}`)],
    [t("review.route"), t("review.routeValue", { pickup: booking.pickup_location, drop: booking.drop_location })],
    [t("review.stops"), booking.stops?.length ? booking.stops.join(" → ") : null],
    [t("review.start"), dateTime(booking.starts_at)],
    [t(oneWay ? "review.endEstimated" : "review.end"), booking.ends_at && dateTime(booking.ends_at)],
    [t("review.distance"), booking.distance_km && <>
      {t(booking.route_source === "maps" ? "review.kmMeasured" : "review.km", { count: Number(booking.distance_km) })}
      {basis && <span className="block text-sm text-muted">{t(`review.${basis}`, { km: Math.round(Number(booking.distance_km) / 2) })}</span>}
    </>],
    [t("review.duration"), booking.duration_minutes && t("review.minutes", { count: booking.duration_minutes })],
    [t("review.passengers"), booking.passenger_count],
    [t("review.luggage"), booking.luggage_bags != null && t("review.bags", { count: booking.luggage_bags })],
    [t("review.contact"), <>{booking.contact_name}<br />{booking.contact_phone}<br />{booking.contact_email}</>],
    [t("review.requirements"), booking.requirements],
    [t("review.payment"), `${t(`payment.${booking.payment_method}`)} · ${t(`paymentStatus.${booking.payment_status}`)}`],
    [t("detail.note"), booking.status_note],
  ] as [string, ReactNode][]).filter(([, value]) => value !== null && value !== undefined && value !== false && value !== "");

  return (
    <article>
      {isNew && (
        <p role="status" className="mb-6 flex items-start gap-3 rounded-2xl border border-[#7be8a4]/45 bg-[#7be8a4]/10 p-5 text-lg">
          <CircleCheck aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-[#7be8a4]" />
          {t(booking.status === "awaiting_payment" ? "detail.receivedPay" : "detail.received", { reference: booking.reference })}
        </p>
      )}
      {justPaid && (
        <p role="status" className="mb-6 flex items-start gap-3 rounded-2xl border border-[#7be8a4]/45 bg-[#7be8a4]/10 p-5 text-lg">
          <CircleCheck aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-[#7be8a4]" />
          {t("pay.paid")}
        </p>
      )}
      <PageTitle
        title={t("detail.title", { reference: booking.reference })}
        text={t("detail.booked", { date: dateTime(booking.created_at) })}
        action={<StatusPill status={booking.status}>{t(`status.${booking.status}`)}</StatusPill>}
      />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-5">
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
          {(payments.length > 0 || refunds.length > 0) && (
            <Panel title={t("detail.payments")}>
              <ul className="divide-y divide-line">
                {payments.map((payment) => (
                  <li key={payment.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                    <span>{t(`payment.${payment.method === "online" ? "online" : "cash"}`)}<span className="block text-sm text-muted">{dateTime(payment.created_at)}{payment.provider_reference && ` · ${payment.provider_reference}`}</span></span>
                    <span className="font-semibold tabular-nums">{money(payment.amount)}</span>
                  </li>
                ))}
                {refunds.map((refund) => (
                  <li key={refund.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                    <span>{t("detail.refund")} <StatusPill status={refund.status}>{t(`refundStatus.${refund.status}`)}</StatusPill><span className="block text-sm text-muted">{dateTime(refund.created_at)}</span></span>
                    <span className="font-semibold tabular-nums">−{money(refund.amount)}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-3 grid gap-1 border-t border-line pt-3 text-[0.95rem]">
                <div className="flex justify-between"><dt className="text-muted">{t("detail.paid")}</dt><dd className="tabular-nums">{money(summary.paid)}</dd></div>
                {Number(summary.refunded) > 0 && <div className="flex justify-between"><dt className="text-muted">{t("detail.refunded")}</dt><dd className="tabular-nums">{money(summary.refunded)}</dd></div>}
              </dl>
            </Panel>
          )}
        </div>

        <div className="grid content-start gap-5">
          <Panel title={t(booking.estimated_total === null && booking.final_fare === null ? "fare.manualTitle" : "fare.title")}>
            <FareBreakdown fare={booking.estimate} finalFare={booking.final_fare} distance={booking.distance_km == null ? null : Number(booking.distance_km)} />
            {Number(booking.cancellation_fee) > 0 && <p className="mt-3 text-muted">{t("detail.feeCharged", { fee: money(Number(booking.cancellation_fee)) })}</p>}
          </Panel>

          {due > 0 && booking.payment_method === "online" && (
            <Panel title={t("pay.title")}>
              {payNote && <p className="mb-4 text-muted">{payNote}</p>}
              {canPay ? <PayButton bookingId={booking.id} amount={due} nonce={nonce} /> : <p className="text-muted">{t("pay.unavailable")}</p>}
            </Panel>
          )}

          {(contact || ["confirmed", "vehicle_assigned"].includes(booking.status)) && (
            <Panel title={t("detail.driver")}>
              {contact ? (
                <div className="grid gap-4">
                  <div className="flex items-center gap-4">
                    {contact.vehicleImage ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a picture from the company's own media library
                      <img src={contact.vehicleImage} alt="" className="h-16 w-24 rounded-xl object-cover" />
                    ) : <span className="grid h-16 w-24 place-items-center rounded-xl bg-white/6"><CarFront aria-hidden="true" className="size-7 text-cyan" /></span>}
                    <div className="min-w-0">
                      <p className="font-semibold">{contact.vehicle_name}</p>
                      <p className="text-sm text-muted">{t("detail.vehicleFacts", { seats: contact.seats, ac: contact.has_ac ? "yes" : "no" })}</p>
                      {contact.registration_number && <p className="mt-0.5 font-mono text-sm tracking-wider">{contact.registration_number}</p>}
                    </div>
                  </div>
                  {!contact.driver_name && <p className="border-t border-line pt-4 text-muted">{t("detail.driverSoon")}</p>}
                  {contact.driver_name && (
                    <div className="flex items-center gap-4 border-t border-line pt-4">
                      {contact.driverPhoto ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a short-lived private link
                        <img src={contact.driverPhoto} alt="" className="size-12 rounded-full object-cover" />
                      ) : <span className="grid size-12 place-items-center rounded-full bg-white/6"><UserRound aria-hidden="true" className="size-6 text-muted" /></span>}
                      <div className="min-w-0">
                        <p className="text-sm text-cyan">{t("detail.driverAssigned")}</p>
                        <p className="font-semibold">{contact.driver_name}</p>
                        {contact.driver_phone
                          ? <a href={`tel:${contact.driver_phone.replace(/[^\d+]/g, "")}`} className="text-cyan underline underline-offset-4">{contact.driver_phone}</a>
                          : <p className="text-sm text-muted">{t("detail.phoneLater")}</p>}
                      </div>
                    </div>
                  )}
                </div>
              ) : <p className="text-muted">{t("detail.driverSoon")}</p>}
            </Panel>
          )}

          <Panel title={t("detail.timeline")}>
            <ol className="space-y-4 border-l-2 border-line pl-5">
              {history.map(({ id, status, created_at, note }, index) => (
                <li key={id} className="relative">
                  <span aria-hidden="true" className={`absolute top-1.5 -left-[1.72rem] size-3 rounded-full ${index === history.length - 1 ? "bg-cyan" : "bg-[#6b7194]"}`} />
                  <p className="font-medium">{t(`status.${status}`)}</p>
                  {note && <p className="text-[0.95rem] break-words text-muted">{note}</p>}
                  <p className="text-sm text-muted"><time dateTime={created_at}>{dateTime(created_at)}</time></p>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {isTrackable(booking.status) && (
          <ButtonLink href={`/dashboard/travels/${booking.reference}/track`} className="!min-h-11 !px-5 !py-2"><MapPinned aria-hidden="true" className="size-4" /> {t("detail.track")}</ButtonLink>
        )}
        <ButtonLink href={`/dashboard/travels/${booking.reference}/receipt`} variant="glass" className="!min-h-11 !px-5 !py-2"><Receipt aria-hidden="true" className="size-4" /> {t("detail.receipt")}</ButtonLink>
        {cancellation.action !== "none" && (
          <CancelBooking bookingId={booking.id} cutoffHours={company.cancellationCutoffHours} mode={cancellation.action} fee={cancellation.fee} />
        )}
        <ButtonLink href="/dashboard/travels/bookings" variant="glass" className="!min-h-11 !px-5 !py-2">{common("back")}</ButtonLink>
      </div>
      <p className="mt-6 text-muted">
        {t("detail.support")}{" "}
        {company.phone || company.email
          ? <a href={company.links.tel ?? company.links.mail ?? undefined} className="font-semibold text-cyan">{company.phone ?? company.email}</a>
          : <ButtonLink href="/dashboard/travels/support" variant="glass" className="!min-h-11 !px-5 !py-2">{common("contactUs")}</ButtonLink>}
      </p>
    </article>
  );
}
