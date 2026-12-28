"use client";

import { Check, CircleAlert, Clock, Gauge, LocateFixed, MapPin, Navigation, Phone, RefreshCw, UserRound } from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { getTripTracking } from "@/actions/tracking";
import type { TripTracking } from "@/lib/tracking";

const EVERY_MS = 10_000;

/** The customer-facing steps, in order. A trip that has started is also "in progress". */
const STEPS = ["confirmed", "assigned", "accepted", "on_way", "arrived", "started", "in_progress", "completed"] as const;
const STEP_OF: Record<string, number> = {
  confirmed: 0, vehicle_assigned: 0, driver_assigned: 1, driver_accepted: 2, driver_en_route: 3, driver_arrived: 4, trip_started: 6, trip_completed: 8,
};

export interface TripDriver { name: string | null; phone: string | null; photo: string | null; vehicle: string; category: string; registration: string | null }

/**
 * Where the driver is, as last reported by their phone, checked every ten seconds while the page
 * is visible. Shown only from the configured time before pickup until the trip ends, and never an
 * out-of-date position presented as live. No arrival time is estimated.
 */
export function TripTracker({ bookingId, initial, mapAvailable, driver }: { bookingId: string; initial: TripTracking; mapAvailable: boolean; driver: TripDriver | null }) {
  const t = useTranslations("travel.track");
  const format = useFormatter();
  const now = useNow({ updateInterval: 5_000 });
  const [trip, setTrip] = useState(initial);
  const [problem, setProblem] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (initial.ended) return;
    let stopped = false;
    async function check() {
      if (document.visibilityState !== "visible") return;
      setChecking(true);
      const result = await getTripTracking(bookingId).catch(() => null);
      if (stopped) return;
      setChecking(false);
      if (result?.ok) {
        setTrip(result.trip);
        setProblem(false);
      } else setProblem(true);
    }
    const timer = window.setInterval(check, EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [bookingId, initial.ended]);

  const location = trip.location;
  const ageSeconds = location ? Math.max(0, (now.getTime() - new Date(location.at).getTime()) / 1000) : null;
  // The server never sends an old reading; between checks the page also stops calling one live.
  const stale = ageSeconds !== null && ageSeconds > trip.thresholds.stale;
  const live = trip.visible && location && !stale;
  const windowMinutes = Math.round((new Date(trip.starts_at).getTime() - new Date(trip.visible_from).getTime()) / 60_000);
  const step = STEP_OF[trip.status] ?? -1;
  const accepted = step >= 2 && !trip.ended;
  const googleMaps = live ? `https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}` : null;
  const mapSrc = `/api/maps/trip/${bookingId}?v=${encodeURIComponent(location?.at ?? trip.status)}`;

  const headline = trip.ended ? t("ended")
    : step < 2 ? t("beforeAccept")
    : !trip.visible ? t("beforeWindow", { minutes: windowMinutes })
    : !live ? t("notAvailable")
    : trip.status === "driver_arrived" ? t("arrived")
    : trip.status === "trip_started" ? t("inProgress")
    : t("onTheWay");

  return (
    <div className="grid gap-5">
      <ol aria-label={t("stepsLabel")} className="surface flex gap-1 overflow-x-auto rounded-2xl p-3 [scrollbar-width:none]">
        {STEPS.map((key, index) => {
          const done = trip.status === "cancelled" || trip.status === "rejected" ? false : index < step || (index === 7 && step >= 8);
          const current = !done && index === step;
          return (
            <li key={key} aria-current={current ? "step" : undefined} className="flex min-w-[7.5rem] flex-1 flex-col items-center gap-1.5 px-1 text-center">
              <span aria-hidden="true" className={`grid size-7 place-items-center rounded-full text-xs font-semibold ${done ? "bg-[#7be8a4] text-ink" : current ? "bg-cyan text-ink ring-4 ring-cyan/25" : "bg-white/10 text-muted"}`}>
                {done ? <Check className="size-4" /> : index + 1}
              </span>
              <span className={`text-sm leading-tight ${current ? "font-semibold" : done ? "" : "text-muted"}`}>{t(`steps.${key}`)}</span>
              <span className="sr-only">{done ? t("stepDone") : current ? t("stepCurrent") : t("stepLater")}</span>
            </li>
          );
        })}
      </ol>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="surface relative overflow-hidden rounded-2xl">
          {mapAvailable && trip.visible ? (
            // eslint-disable-next-line @next/next/no-img-element -- a fresh picture from this site's own map endpoint
            <img src={mapSrc} alt={t("mapAlt")} width={1280} height={720} className="aspect-video w-full bg-[#151a36] object-cover" />
          ) : (
            <div className="grid aspect-video place-items-center bg-[radial-gradient(circle_at_center,rgb(56_217_248/0.12),transparent_60%)] p-6 text-center">
              <div className="grid justify-items-center gap-3">
                {trip.visible ? <LocateFixed aria-hidden="true" className="size-10 text-cyan" /> : <Clock aria-hidden="true" className="size-10 text-cyan" />}
                <p className="max-w-[40ch] text-muted">{trip.visible ? t("mapUnavailable") : headline}</p>
                {!trip.visible && accepted && <p className="text-sm text-muted">{t("windowOpens", { time: format.dateTime(new Date(trip.visible_from), { timeStyle: "short" }) })}</p>}
                {googleMaps && <a href={googleMaps} target="_blank" rel="noopener noreferrer" className="font-semibold text-cyan underline underline-offset-4">{t("openInMaps")}</a>}
              </div>
            </div>
          )}
          <span className="absolute top-3 left-3 inline-flex items-center gap-2 rounded-full bg-ink/80 px-3 py-1.5 text-sm font-medium backdrop-blur">
            <span aria-hidden="true" className={`size-2 rounded-full ${live ? "animate-pulse bg-[#7be8a4]" : "bg-white/40"}`} />
            {live ? t("liveBadge") : t("notLiveBadge")}
          </span>
        </div>

        <div className="grid content-start gap-5">
          <section className="surface rounded-2xl p-5" aria-live="polite">
            <h2 className="card-title flex items-center gap-2 text-lg">
              <Navigation aria-hidden="true" className="size-5 text-cyan" /> {t("liveTitle")}
              {checking && <RefreshCw aria-hidden="true" className="ml-auto size-4 animate-spin text-muted" />}
            </h2>
            <p className="mt-3">{headline}</p>
            {live && (
              <dl className="mt-4 grid gap-3 text-[0.95rem]">
                <div className="flex justify-between gap-4"><dt className="text-muted">{t("lastUpdateLabel")}</dt><dd><time dateTime={location.at}>{format.relativeTime(new Date(location.at), now)}</time></dd></div>
                {trip.distance_to_pickup_m != null && (
                  <div className="flex justify-between gap-4"><dt className="text-muted">{t("distanceLabel")}</dt><dd>{t("distance", { km: (trip.distance_to_pickup_m / 1000).toFixed(1) })}</dd></div>
                )}
                {location.speed != null && (
                  <div className="flex justify-between gap-4"><dt className="flex items-center gap-1.5 text-muted"><Gauge aria-hidden="true" className="size-4" /> {t("speedLabel")}</dt><dd>{t("speed", { speed: Math.round(Number(location.speed)) })}</dd></div>
                )}
                {location.accuracy != null && (
                  <div className="flex justify-between gap-4"><dt className="text-muted">{t("accuracyLabel")}</dt><dd>{t("accuracy", { metres: Math.round(Number(location.accuracy)) })}</dd></div>
                )}
                {googleMaps && <a href={googleMaps} target="_blank" rel="noopener noreferrer" className="font-semibold text-cyan underline underline-offset-4">{t("openInMaps")}</a>}
              </dl>
            )}
            {live && trip.distance_to_pickup_m != null && <p className="mt-3 text-sm text-muted">{t("noEta")}</p>}
            {((trip.visible && stale) || problem) && (
              <p role="status" className="mt-4 flex items-start gap-2 rounded-xl border border-[#ffb86b]/40 bg-[#ffb86b]/10 p-3 text-sm text-[#ffcf99]">
                <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> {problem ? t("unavailable") : t("stale")}
              </p>
            )}
            <dl className="mt-5 grid gap-3 border-t border-line pt-4 text-[0.95rem]">
              <div><dt className="flex items-center gap-1.5 text-muted"><Clock aria-hidden="true" className="size-4" /> {t("pickupTime")}</dt><dd>{format.dateTime(new Date(trip.starts_at), { dateStyle: "medium", timeStyle: "short" })}</dd></div>
              <div><dt className="flex items-center gap-1.5 text-muted"><MapPin aria-hidden="true" className="size-4 text-[#7be8a4]" /> {t("pickup")}</dt><dd className="break-words">{trip.pickup}</dd></div>
              <div><dt className="flex items-center gap-1.5 text-muted"><MapPin aria-hidden="true" className="size-4 text-[#ff6b7a]" /> {t("drop")}</dt><dd className="break-words">{trip.drop}</dd></div>
            </dl>
          </section>

          {driver && step >= 1 && (
            <section className="surface rounded-2xl p-5">
              <h2 className="card-title text-lg">{t("driverTitle")}</h2>
              <div className="mt-3 flex items-center gap-3">
                {driver.photo
                  // eslint-disable-next-line @next/next/no-img-element -- a private, short-lived link
                  ? <img src={driver.photo} alt="" width={56} height={56} className="size-14 rounded-full object-cover" />
                  : <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-white/8"><UserRound className="size-6 text-muted" /></span>}
                <div className="min-w-0">
                  <p className="font-semibold">{driver.name ?? t("driverPending")}</p>
                  <p className="text-sm text-muted">{[driver.vehicle, driver.category].join(" · ")}</p>
                  {driver.registration && <p className="text-sm">{t("registration", { number: driver.registration })}</p>}
                </div>
              </div>
              {driver.phone && !trip.ended && (
                <a href={`tel:${driver.phone.replace(/[^\d+]/g, "")}`} className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-cyan underline underline-offset-4">
                  <Phone aria-hidden="true" className="size-4" /> {t("callDriver", { phone: driver.phone })}
                </a>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
