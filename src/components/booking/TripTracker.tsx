"use client";

import { CircleAlert, Gauge, LocateFixed, MapPin, Navigation, RefreshCw } from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { getTripTracking, type TripTracking } from "@/actions/tracking";

const EVERY_MS = 10_000;
const STALE_MS = 5 * 60_000;

/**
 * Shows where the vehicle is, as last reported by the driver's phone, and checks again every
 * ten seconds while the page is visible. It never guesses or animates a position.
 */
export function TripTracker({ bookingId, initial, mapAvailable }: { bookingId: string; initial: TripTracking; mapAvailable: boolean }) {
  const t = useTranslations("travel.track");
  const status = useTranslations("booking.status");
  const format = useFormatter();
  const now = useNow({ updateInterval: 15_000 });
  const [trip, setTrip] = useState(initial);
  const [problem, setProblem] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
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
  }, [bookingId]);

  const location = trip.location;
  const age = location ? now.getTime() - new Date(location.at).getTime() : null;
  const stale = age !== null && age > STALE_MS;
  const googleMaps = location && `https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}`;
  const mapSrc = `/api/maps/trip/${bookingId}?v=${encodeURIComponent(location?.at ?? trip.status)}`;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="surface relative overflow-hidden rounded-2xl">
        {mapAvailable ? (
          // eslint-disable-next-line @next/next/no-img-element -- a fresh picture from this site's own map endpoint
          <img src={mapSrc} alt={t("mapAlt")} width={1280} height={720} className="aspect-video w-full bg-[#151a36] object-cover" />
        ) : (
          <div className="grid aspect-video place-items-center bg-[radial-gradient(circle_at_center,rgb(56_217_248/0.12),transparent_60%)] p-6 text-center">
            <div className="grid justify-items-center gap-3">
              <LocateFixed aria-hidden="true" className="size-10 text-cyan" />
              <p className="max-w-[40ch] text-muted">{t("mapUnavailable")}</p>
              {googleMaps && <a href={googleMaps} target="_blank" rel="noopener noreferrer" className="font-semibold text-cyan underline underline-offset-4">{t("openInMaps")}</a>}
            </div>
          </div>
        )}
        <span className="absolute top-3 left-3 inline-flex items-center gap-2 rounded-full bg-ink/80 px-3 py-1.5 text-sm font-medium backdrop-blur">
          <span aria-hidden="true" className={`size-2 rounded-full ${trip.visible && location && !stale ? "animate-pulse bg-[#7be8a4]" : "bg-white/40"}`} />
          {status(trip.status)}
        </span>
      </div>

      <div className="surface rounded-2xl p-5" aria-live="polite">
        <h2 className="card-title flex items-center gap-2 text-lg">
          <Navigation aria-hidden="true" className="size-5 text-cyan" /> {t("liveTitle")}
          {checking && <RefreshCw aria-hidden="true" className="ml-auto size-4 animate-spin text-muted" />}
        </h2>
        {!trip.visible ? (
          <p className="mt-3 text-muted">{t("notYet")}</p>
        ) : !location ? (
          <p className="mt-3 text-muted">{t("waiting")}</p>
        ) : (
          <dl className="mt-4 grid gap-3 text-[0.95rem]">
            <div className="flex justify-between gap-4"><dt className="text-muted">{t("lastUpdateLabel")}</dt><dd><time dateTime={location.at}>{format.relativeTime(new Date(location.at), now)}</time></dd></div>
            {location.speed != null && (
              <div className="flex justify-between gap-4"><dt className="flex items-center gap-1.5 text-muted"><Gauge aria-hidden="true" className="size-4" /> {t("speedLabel")}</dt><dd>{t("speed", { speed: Math.round(Number(location.speed)) })}</dd></div>
            )}
            {location.accuracy != null && (
              <div className="flex justify-between gap-4"><dt className="text-muted">{t("accuracyLabel")}</dt><dd>{t("accuracy", { metres: Math.round(Number(location.accuracy)) })}</dd></div>
            )}
            {googleMaps && <a href={googleMaps} target="_blank" rel="noopener noreferrer" className="font-semibold text-cyan underline underline-offset-4">{t("openInMaps")}</a>}
          </dl>
        )}
        {(stale || problem) && (
          <p role="status" className="mt-4 flex items-start gap-2 rounded-xl border border-[#ffb86b]/40 bg-[#ffb86b]/10 p-3 text-sm text-[#ffcf99]">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> {problem ? t("unavailable") : t("stale")}
          </p>
        )}
        <dl className="mt-5 grid gap-3 border-t border-line pt-4 text-[0.95rem]">
          <div><dt className="flex items-center gap-1.5 text-muted"><MapPin aria-hidden="true" className="size-4 text-[#7be8a4]" /> {t("pickup")}</dt><dd className="break-words">{trip.pickup}</dd></div>
          <div><dt className="flex items-center gap-1.5 text-muted"><MapPin aria-hidden="true" className="size-4 text-[#ff6b7a]" /> {t("drop")}</dt><dd className="break-words">{trip.drop}</dd></div>
        </dl>
      </div>
    </div>
  );
}
