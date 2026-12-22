import { MapPin, Navigation, Phone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { declineTrip, moveTrip, reportIssue } from "@/actions/trips";
import { ActionButton, Area, Form } from "@/components/Form";
import { LocationShare } from "@/components/LocationShare";
import { Details, Panel, Pill } from "@/components/ui";
import { getShow } from "@/lib/show";
import { navigationLink, nextStep, SHARING, type Trip } from "@/lib/trips";

interface TripCardProps {
  trip: Trip;
  /** Shows every detail, the actions, location sharing and problem reporting. */
  full?: boolean;
  /** Seconds between location reports, from the company settings. */
  locationEvery?: number;
  /** Trip actions are hidden for drivers who are not active. The database refuses them anyway. */
  canOperate: boolean;
}

/** One of the driver's trips: where, when, who, and the next step. */
export async function TripCard({ trip, full = false, locationEvery = 10, canOperate }: TripCardProps) {
  const t = await getTranslations("trip");
  const status = await getTranslations("status");
  const show = await getShow();
  const step = nextStep[trip.status];
  const oneWay = trip.trip_type === "one_way" || trip.trip_type === "airport";

  return (
    <Panel
      title={show.time(trip.starts_at)}
      action={<Pill status={trip.status}>{status(trip.status)}</Pill>}
    >
      <p className="mb-3 font-mono text-sm tracking-wide text-muted">{trip.reference} · {t(`types.${trip.trip_type}`)}</p>
      <ol className="mb-4 grid gap-2">
        <li className="flex gap-3"><MapPin aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-cyan" /><span><span className="block text-sm text-muted">{t("pickup")}</span>{trip.pickup_location}</span></li>
        {trip.stops?.map((stop, index) => (
          <li key={index} className="flex gap-3 pl-8 text-[0.95rem]"><span><span className="text-sm text-muted">{t("stop", { number: index + 1 })}: </span>{stop}</span></li>
        ))}
        <li className="flex gap-3"><MapPin aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-violet" /><span><span className="block text-sm text-muted">{t("drop")}</span>{trip.drop_location}</span></li>
      </ol>

      {full && (
        <Details rows={[
          [t(oneWay ? "expectedEnd" : "returns"), trip.ends_at && show.time(trip.ends_at)],
          [t("distance"), trip.distance_km && `${show.count(trip.distance_km)} km`],
          [t("duration"), trip.duration_minutes && t("minutes", { count: trip.duration_minutes })],
          [t("vehicle"), [trip.vehicle_name, trip.vehicle_model, trip.registration_number].filter(Boolean).join(" · ")],
          [t("customer"), trip.contact_name],
          [t("phone"), trip.contact_phone
            ? <a key="p" href={`tel:${trip.contact_phone.replace(/[^\d+]/g, "")}`} className="link inline-flex items-center gap-2"><Phone aria-hidden="true" className="size-4" /> {trip.contact_phone}</a>
            : t("phoneAfterAccept")],
          [t("passengers"), trip.passenger_count],
          [t("luggage"), trip.luggage_bags],
          [t("instructions"), trip.requirements],
          [t("payment"), t(`paymentStatus.${trip.payment_status}`)],
        ]} />
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        {trip.status !== "trip_completed" && (
          <a href={navigationLink(trip.status === "trip_started" ? trip.drop_lat : trip.pickup_lat, trip.status === "trip_started" ? trip.drop_lng : trip.pickup_lng, trip.status === "trip_started" ? trip.drop_location : trip.pickup_location)}
            target="_blank" rel="noopener noreferrer" className="button button-quiet min-h-12">
            <Navigation aria-hidden="true" className="size-4" /> {t(trip.status === "trip_started" ? "navigateDrop" : "navigatePickup")}
          </a>
        )}
        {!full && <Link href={`/trips/${trip.id}`} className="button button-quiet min-h-12">{t("open")}</Link>}
      </div>

      {full && canOperate && SHARING.includes(trip.status) && (
        <div className="mt-5"><LocationShare bookingId={trip.id} everySeconds={locationEvery} /></div>
      )}

      {full && canOperate && trip.status !== "trip_completed" && (
        <div className="mt-5 grid gap-4">
          <div className="flex flex-wrap items-start gap-3 [&_.button]:min-h-12 [&_.button]:px-6 [&_.button]:text-base">
            {step && (
              <ActionButton action={moveTrip} fields={{ booking: trip.id, status: step.status }} label={t(`steps.${step.label}`)} tone="main"
                confirm={step.confirm ? t("completeConfirm") : undefined} />
            )}
            {(trip.status === "driver_accepted" || trip.status === "driver_en_route") && (
              <ActionButton action={moveTrip} fields={{ booking: trip.id, status: "trip_started" }} label={t("steps.startNow")} confirm={t("startNowConfirm")} />
            )}
          </div>
          {step?.status === "driver_en_route" && <p className="text-sm text-muted">{t("tooEarlyHint")}</p>}
          {(trip.status === "driver_assigned" || trip.status === "driver_accepted") && (
            <details className="rounded-2xl border border-line p-4">
              <summary className="cursor-pointer font-medium">{t("decline")}</summary>
              <Form action={declineTrip} submit={t("declineAction")} tone="danger" className="mt-3 grid gap-3">
                <input type="hidden" name="booking" value={trip.id} />
                <Area label={t("declineReason")} name="reason" rows={2} maxLength={300} hint={t("declineHint")} />
              </Form>
            </details>
          )}
        </div>
      )}

      {full && canOperate && (
        <details className="mt-4 rounded-2xl border border-line p-4">
          <summary className="cursor-pointer font-medium">{t("report")}</summary>
          <Form action={reportIssue} submit={t("reportAction")} tone="quiet" className="mt-3 grid gap-3" success={t("reported")}>
            <input type="hidden" name="booking" value={trip.id} />
            <Area label={t("reportLabel")} name="message" rows={3} maxLength={1000} hint={t("reportHint")} />
          </Form>
        </details>
      )}
    </Panel>
  );
}
