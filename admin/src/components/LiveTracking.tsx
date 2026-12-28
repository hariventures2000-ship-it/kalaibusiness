"use client";

import { CircleAlert, Gauge, LoaderCircle, LocateFixed, MapPin, Navigation, Phone, Radio, Route, Search, Smartphone, UserRound } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { driverTrail, liveSnapshot, setTrackingOverride, type LiveDriver, type LiveSnapshot } from "@/actions/tracking";
import { LiveMap } from "./LiveMap";

const FILTERS = ["all", "on_duty", "available", "assigned", "on_trip", "offline", "stale"] as const;
type Filter = (typeof FILTERS)[number];
const EVERY_MS = 5_000;
const PHOTOS_EVERY_MS = 8 * 60_000;
const STATE_TONE: Record<LiveDriver["state"], string> = {
  on_trip: "bg-[#38d9f8]/15 text-[#7fe6fb]", assigned: "bg-[#a78bfa]/15 text-[#c9b8ff]", available: "bg-[#7be8a4]/15 text-[#9df0bb]", offline: "bg-white/8 text-muted",
};
const FRESH_TONE: Record<LiveDriver["freshness"], string> = { fresh: "text-[#7be8a4]", delayed: "text-[#ffe08a]", stale: "text-[#ffb86b]", lost: "text-[#ff8a96]", none: "text-muted" };
const ALERT_TONE: Record<string, string> = { "1-high": "border-[#ff6b7a]/50 bg-[#ff6b7a]/10", "2-medium": "border-[#ffb86b]/50 bg-[#ffb86b]/10", "3-info": "border-line bg-white/5" };
const isStale = (driver: LiveDriver) => driver.state !== "offline" && ["stale", "lost", "none"].includes(driver.freshness);
const indiaDate = (iso: string) => new Date(Date.parse(iso) + 5.5 * 3600_000).toISOString().slice(0, 10);

function matches(driver: LiveDriver, filter: Filter) {
  if (filter === "all") return true;
  if (filter === "on_duty") return driver.on_duty;
  if (filter === "stale") return isStale(driver);
  return driver.state === filter;
}

/**
 * The owner's live view: every approved driver, where their phone last reported, what they are
 * doing, and alerts worked out by the database. Asks for fresh data every five seconds while the
 * tab is visible, without reloading the page.
 */
export function LiveTracking({ initial, initialPhotos }: { initial: LiveSnapshot; initialPhotos: Record<string, string> }) {
  const t = useTranslations("live");
  const errors = useTranslations("errors");
  const format = useFormatter();
  const [snapshot, setSnapshot] = useState(initial);
  const [photos, setPhotos] = useState(initialPhotos);
  const [clock, setClock] = useState(() => Date.parse(initial.now));
  const [problem, setProblem] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [category, setCategory] = useState("");
  const [day, setDay] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [trail, setTrail] = useState<{ driver: string; label: string; points: [number, number][] } | null>(null);
  const [loadingTrail, setLoadingTrail] = useState(false);
  const [overrideBusy, setOverrideBusy] = useState(false);
  // The first photo links were made with the first snapshot.
  const photosAt = useRef(Date.parse(initial.now));
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current || document.visibilityState !== "visible") return;
    busy.current = true;
    const withPhotos = Date.now() - photosAt.current > PHOTOS_EVERY_MS;
    const result = await liveSnapshot(withPhotos).catch(() => null);
    busy.current = false;
    setClock(Date.now());
    if (!result || !result.ok) return setProblem(result ? result.code : "NETWORK");
    setProblem(null);
    setSnapshot(result.snapshot);
    if (result.photos) {
      photosAt.current = Date.now();
      setPhotos(result.photos);
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => void refresh(), EVERY_MS);
    const again = () => void refresh();
    document.addEventListener("visibilitychange", again);
    window.addEventListener("online", again);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("online", again);
    };
  }, [refresh]);

  const categories = useMemo(() => {
    const seen = new Map<string, string>();
    for (const driver of snapshot.drivers) if (driver.vehicle) seen.set(driver.vehicle.category_id, driver.vehicle.category);
    return [...seen].sort((a, b) => a[1].localeCompare(b[1]));
  }, [snapshot.drivers]);

  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    return snapshot.drivers.filter((driver) =>
      matches(driver, filter)
      && (!category || driver.vehicle?.category_id === category)
      && (!day || (driver.trip && indiaDate(driver.trip.starts_at) === day))
      && (!words || [driver.name, driver.code, driver.vehicle?.registration, driver.trip?.reference].some((value) => value?.toLowerCase().includes(words))));
  }, [snapshot.drivers, filter, category, day, query]);

  const chosen = snapshot.drivers.find((driver) => driver.id === selected) ?? null;
  const ago = (iso: string) => format.relativeTime(new Date(iso), new Date(Math.max(clock, Date.parse(iso))));
  const counts = Object.fromEntries(FILTERS.map((key) => [key, snapshot.drivers.filter((driver) => matches(driver, key)).length])) as Record<Filter, number>;

  async function showTrail(driver: LiveDriver, booking: string | null) {
    setLoadingTrail(true);
    const result = await driverTrail({ driver: driver.id, booking, hours: 12 }).catch(() => null);
    setLoadingTrail(false);
    if (!result || !result.ok) return setProblem(result ? result.code : "NETWORK");
    setTrail({ driver: driver.id, label: booking ? t("trailTrip") : t("trailToday"), points: result.points.map(([lat, lng]) => [Number(lat), Number(lng)]) });
  }

  async function toggleOverride(booking: string, on: boolean) {
    setOverrideBusy(true);
    const result = await setTrackingOverride(booking, on).catch(() => null);
    setOverrideBusy(false);
    if (!result || !result.ok) return setProblem(result ? result.code : "NETWORK");
    await refresh();
  }

  function choose(id: string) {
    setSelected(id);
    if (trail && trail.driver !== id) setTrail(null);
  }

  const summary = snapshot.summary;
  const cards: [string, number, Filter | null][] = [
    ["approved", summary.approved, "all"], ["onDuty", summary.on_duty, "on_duty"], ["onTrip", summary.on_trip, "on_trip"], ["available", summary.available, "available"],
    ["offlineCount", summary.offline, "offline"], ["staleCount", summary.stale, "stale"], ["activeBookings", summary.active_bookings, null], ["completedToday", summary.completed_today, null],
  ];

  return (
    <div className="grid gap-5">
      {!snapshot.settings.enabled && <p role="status" className="panel border-[#ffb86b]/40 p-4 text-[#ffcf99]">{t("trackingOff")}</p>}
      <ul aria-label={t("summary")} className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map(([key, value, target]) => (
          <li key={key}>
            {target ? (
              <button type="button" onClick={() => setFilter(target)} aria-pressed={filter === target}
                className={`panel w-full p-4 text-left transition-colors hover:border-white/30 ${filter === target ? "border-cyan/60" : ""}`}>
                <span className="block text-sm text-muted">{t(`cards.${key}`)}</span>
                <span className={`mt-1 block text-2xl font-semibold ${key === "staleCount" && value > 0 ? "text-[#ffb86b]" : ""}`}>{value}</span>
              </button>
            ) : (
              <div className="panel p-4"><span className="block text-sm text-muted">{t(`cards.${key}`)}</span><span className="mt-1 block text-2xl font-semibold">{value}</span></div>
            )}
          </li>
        ))}
      </ul>

      {snapshot.alerts.length > 0 && (
        <section aria-labelledby="alerts" className="panel p-4 sm:p-5">
          <h2 id="alerts" className="title mb-3 flex items-center gap-2 text-lg"><CircleAlert aria-hidden="true" className="size-5 text-[#ffb86b]" /> {t("alertsTitle", { count: snapshot.alerts.length })}</h2>
          <ul className="grid gap-2 lg:grid-cols-2">
            {snapshot.alerts.slice(0, 12).map((alert, index) => (
              <li key={`${alert.kind}-${alert.booking ?? alert.driver}-${index}`} className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3 py-2 text-sm ${ALERT_TONE[alert.level] ?? ALERT_TONE["3-info"]}`}>
                <span className="min-w-0 flex-1">
                  {t(`alerts.${alert.kind}`, { name: alert.name ?? "", reference: alert.reference ?? "", minutes: alert.minutes ?? 0, metres: alert.metres ?? 0 })}
                  {alert.at && <span className="block text-muted">{ago(alert.at)}</span>}
                </span>
                {alert.driver && <button type="button" onClick={() => choose(alert.driver!)} className="link">{t("show")}</button>}
                {alert.booking && <Link href={`/bookings/${alert.booking}`} className="link">{t("booking")}</Link>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-end gap-3" role="group" aria-label={t("filters")}>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((key) => (
            <button key={key} type="button" onClick={() => setFilter(key)} aria-pressed={filter === key}
              className={`min-h-10 rounded-full border px-3.5 text-sm ${filter === key ? "border-cyan bg-cyan/15 text-white" : "border-line text-muted hover:text-white"}`}>
              {t(`filter.${key}`)} <span className="text-muted">{counts[key]}</span>
            </button>
          ))}
        </div>
        <label className="grid gap-1 text-sm text-muted">{t("category")}
          <select value={category} onChange={(event) => setCategory(event.target.value)} className="field !min-h-10 !py-1.5">
            <option value="">{t("allCategories")}</option>
            {categories.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm text-muted">{t("tripDate")}
          <input type="date" value={day} onChange={(event) => setDay(event.target.value)} className="field !min-h-10 !py-1.5" />
        </label>
        <label className="grid min-w-[12rem] flex-1 gap-1 text-sm text-muted">{t("search")}
          <span className="relative"><Search aria-hidden="true" className="absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchHint")} className="field !min-h-10 w-full !py-1.5 !pl-9" />
          </span>
        </label>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid content-start gap-3">
          <LiveMap drivers={shown} selected={selected} onSelect={choose} trail={trail && trail.driver === selected ? trail.points : null}
            labels={{ recenter: t("recenter"), pickup: t("pickup"), drop: t("drop"), lastKnown: t("lastKnown"), noPositions: t("noPositions"), mapLabel: t("mapLabel") }} />
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted" aria-live="polite">
            <span className="inline-flex items-center gap-1.5"><Radio aria-hidden="true" className="size-4 text-cyan" /> {t("updated", { time: format.dateTime(new Date(clock), { timeStyle: "medium" }) })}</span>
            {(["on_trip", "assigned", "available", "offline"] as const).map((key) => (
              <span key={key} className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={`size-3 rounded-full ${STATE_TONE[key].split(" ")[0]} ring-2 ring-current`} /> {t(`state.${key}`)}</span>
            ))}
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-3 rounded-full border-2 border-dashed border-[#ffb86b]" /> {t("staleLegend")}</span>
          </p>
          {problem && <p role="alert" className="text-sm text-[#ff8a96]">{errors.has(problem) ? errors(problem) : t("refreshFailed")}</p>}
        </div>

        <aside aria-label={t("driverPanel")} className="panel max-h-[min(80vh,52rem)] overflow-y-auto p-0">
          {chosen ? (
            <DriverDetail driver={chosen} photo={chosen.photo ? photos[chosen.photo] : undefined} ago={ago} trail={trail?.driver === chosen.id ? trail : null}
              loadingTrail={loadingTrail} onTrail={(booking) => showTrail(chosen, booking)} onClose={() => { setSelected(null); setTrail(null); }}
              overrideBusy={overrideBusy} onOverride={toggleOverride} />
          ) : (
            <ul className="divide-y divide-line">
              {shown.length === 0 && <li className="p-5 text-muted">{t("noDrivers")}</li>}
              {shown.map((driver) => (
                <li key={driver.id}>
                  <button type="button" onClick={() => choose(driver.id)} className="flex w-full items-start gap-3 p-4 text-left hover:bg-white/5">
                    <span className={`mt-0.5 rounded-full px-2 py-0.5 text-xs font-semibold ${STATE_TONE[driver.state]}`}>{t(`state.${driver.state}`)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{driver.name}</span>
                      <span className="block truncate text-sm text-muted">{[driver.vehicle?.registration, driver.trip?.reference].filter(Boolean).join(" · ") || t("noVehicle")}</span>
                      <span className={`block text-sm ${FRESH_TONE[driver.freshness]}`}>{driver.location ? t(`fresh.${driver.freshness}`, { ago: ago(driver.location.at) }) : t("fresh.none")}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}

interface DetailProps {
  driver: LiveDriver;
  photo?: string;
  ago: (iso: string) => string;
  trail: { label: string; points: [number, number][] } | null;
  loadingTrail: boolean;
  onTrail: (booking: string | null) => void;
  onClose: () => void;
  overrideBusy: boolean;
  onOverride: (booking: string, on: boolean) => void;
}

function DriverDetail({ driver, photo, ago, trail, loadingTrail, onTrail, onClose, overrideBusy, onOverride }: DetailProps) {
  const t = useTranslations("live");
  const status = useTranslations("booking.status");
  const format = useFormatter();
  const location = driver.location;
  const trip = driver.trip;
  const row = (label: string, value: ReactNode) => (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 py-1.5"><dt className="text-muted">{label}</dt><dd className="min-w-0 break-words">{value}</dd></div>
  );
  return (
    <div className="p-5">
      <div className="flex items-start gap-3">
        {photo
          // eslint-disable-next-line @next/next/no-img-element -- a private, short-lived link
          ? <img src={photo} alt="" width={56} height={56} className="size-14 shrink-0 rounded-full object-cover" />
          : <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full bg-white/8"><UserRound className="size-6 text-muted" /></span>}
        <div className="min-w-0 flex-1">
          <h2 className="title truncate text-lg">{driver.name}</h2>
          <p className="text-sm text-muted">{driver.code ? t("driverCode", { code: driver.code }) : t("driverId", { id: driver.id.slice(0, 8) })} · {t("verified")}</p>
          <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${STATE_TONE[driver.state]}`}>{t(`state.${driver.state}`)}</span>
        </div>
        <button type="button" onClick={onClose} className="link text-sm">{t("back")}</button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={`tel:${driver.phone.replace(/[^\d+]/g, "")}`} className="button !min-h-10"><Phone aria-hidden="true" className="size-4" /> {t("call", { phone: driver.phone })}</a>
        <Link href={`/drivers/${driver.id}`} className="button button-quiet !min-h-10">{t("profile")}</Link>
      </div>

      <h3 className="title mt-5 mb-1 text-base">{t("dutyTitle")}</h3>
      <dl className="text-sm">
        {row(t("duty"), driver.on_duty && driver.duty_since ? t("onDutySince", { ago: ago(driver.duty_since) }) : t("offDuty"))}
        {driver.platform && row(t("device"), <span className="inline-flex items-center gap-1.5"><Smartphone aria-hidden="true" className="size-4" /> {t(`platforms.${driver.platform}`)}</span>)}
        {row(t("vehicle"), driver.vehicle ? `${driver.vehicle.name}${driver.vehicle.registration ? ` · ${driver.vehicle.registration}` : ""} · ${driver.vehicle.category}` : t("noVehicle"))}
        {driver.vehicle && row(t("source"), t(`sources.${driver.vehicle.source}`))}
        {driver.awaiting_accept > 0 && row(t("waitingAccept"), driver.awaiting_accept)}
      </dl>

      <h3 className="title mt-5 mb-1 text-base">{t("locationTitle")}</h3>
      {location ? (
        <dl className="text-sm">
          {row(t("lastUpdate"), <span className={FRESH_TONE[driver.freshness]}>{format.dateTime(new Date(location.at), { dateStyle: "medium", timeStyle: "medium" })} ({ago(location.at)})</span>)}
          {!location.this_shift && driver.on_duty && row("", <span className="text-[#ffb86b]">{t("previousShift")}</span>)}
          {row(t("position"), <a href={`https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}`} target="_blank" rel="noopener noreferrer" className="link">{Number(location.lat).toFixed(5)}, {Number(location.lng).toFixed(5)}</a>)}
          {location.accuracy != null && row(t("accuracy"), t("metres", { metres: Math.round(location.accuracy) }))}
          {location.speed != null && row(t("speed"), <span className="inline-flex items-center gap-1.5"><Gauge aria-hidden="true" className="size-4" /> {t("kmh", { speed: Math.round(location.speed) })}</span>)}
          {location.heading != null && row(t("heading"), <span className="inline-flex items-center gap-1.5"><Navigation aria-hidden="true" className="size-4" style={{ rotate: `${location.heading - 45}deg` }} /> {Math.round(location.heading)}°</span>)}
          {row(t("sourceOfReading"), t(`sources.${location.source}`))}
        </dl>
      ) : <p className="text-sm text-muted">{t("noLocation")}</p>}

      <h3 className="title mt-5 mb-1 text-base">{t("tripTitle")}</h3>
      {trip ? (
        <>
          <dl className="text-sm">
            {row(t("booking"), <Link href={`/bookings/${trip.id}`} className="link">{trip.reference}</Link>)}
            {row(t("status"), status(trip.status))}
            {row(t("pickupTime"), format.dateTime(new Date(trip.starts_at), { dateStyle: "medium", timeStyle: "short" }))}
            {row(t("pickup"), <span className="inline-flex items-start gap-1.5"><MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#7be8a4]" /> {trip.pickup}</span>)}
            {row(t("drop"), <span className="inline-flex items-start gap-1.5"><MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#ff6b7a]" /> {trip.drop}</span>)}
            {trip.contact && row(t("customer"), trip.contact)}
          </dl>
          {["driver_accepted", "driver_en_route"].includes(trip.status) && (
            <div className="mt-3 rounded-xl border border-line bg-black/15 p-3 text-sm">
              <p>{trip.override ? t("overrideOn") : t("overrideOff")}</p>
              <button type="button" disabled={overrideBusy} onClick={() => onOverride(trip.id, !trip.override)} className="button button-quiet mt-2 !min-h-10">
                {overrideBusy && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />} {trip.override ? t("overrideStop") : t("overrideStart")}
              </button>
            </div>
          )}
        </>
      ) : <p className="text-sm text-muted">{t("noTrip")}</p>}

      <h3 className="title mt-5 mb-2 text-base">{t("historyTitle")}</h3>
      <div className="flex flex-wrap gap-2">
        {trip && <button type="button" disabled={loadingTrail} onClick={() => onTrail(trip.id)} className="button button-quiet !min-h-10"><Route aria-hidden="true" className="size-4" /> {t("trailTrip")}</button>}
        <button type="button" disabled={loadingTrail} onClick={() => onTrail(null)} className="button button-quiet !min-h-10"><LocateFixed aria-hidden="true" className="size-4" /> {t("trailToday")}</button>
      </div>
      {loadingTrail && <p className="mt-2 text-sm text-muted">{t("loadingTrail")}</p>}
      {trail && <p className="mt-2 text-sm text-muted">{trail.points.length > 1 ? t("trailShown", { label: trail.label, count: trail.points.length }) : t("trailEmpty")}</p>}
      <p className="mt-3 text-xs text-muted">{t("trailNote")}</p>
    </div>
  );
}
