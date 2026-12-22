"use client";

import { LocateFixed, LocateOff, SignalLow, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { shareLocation } from "@/actions/trips";

type State = "idle" | "starting" | "sharing" | "weak" | "denied" | "unsupported" | "offline" | "ended" | "error";

/** Readings less precise than this are still sent, but the driver is told the signal is weak. */
const WEAK_METRES = 150;

/**
 * Sends this phone's real position while the driver keeps the page open during their trip.
 * Nothing is sent until the driver presses start; it stops when they press stop, leave the
 * page, or the trip ends. Nothing is ever made up when there is no signal.
 */
export function LocationShare({ bookingId, everySeconds }: { bookingId: string; everySeconds: number }) {
  const t = useTranslations("trip.location");
  const [state, setState] = useState<State>("idle");
  const [lastSent, setLastSent] = useState<Date | null>(null);
  const [sharing, setSharing] = useState(false);
  const watch = useRef<number | null>(null);
  const sentAt = useRef(0);
  const everyMs = Math.min(Math.max(everySeconds, 5), 120) * 1000;

  function stop(next: State = "idle") {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    setSharing(false);
    setState(next);
  }

  useEffect(() => () => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
  }, []);

  useEffect(() => {
    const offline = () => watch.current !== null && setState("offline");
    const online = () => watch.current !== null && setState("sharing");
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, []);

  function start() {
    if (!("geolocation" in navigator)) return setState("unsupported");
    setState("starting");
    setSharing(true);
    watch.current = navigator.geolocation.watchPosition(
      async ({ coords }) => {
        if (!navigator.onLine) return setState("offline");
        const now = Date.now();
        if (now - sentAt.current < everyMs) return;
        sentAt.current = now;
        const result = await shareLocation({
          booking: bookingId,
          lat: Number(coords.latitude.toFixed(6)),
          lng: Number(coords.longitude.toFixed(6)),
          accuracy: Number.isFinite(coords.accuracy) ? Math.round(coords.accuracy) : null,
          heading: coords.heading != null && Number.isFinite(coords.heading) ? Math.round(coords.heading) % 360 : null,
          speed: coords.speed != null && Number.isFinite(coords.speed) ? Math.round(coords.speed * 3.6) : null,
        }).catch(() => ({ ok: false, code: "NETWORK" }));
        if (result.ok) {
          setLastSent(new Date());
          setState(coords.accuracy > WEAK_METRES ? "weak" : "sharing");
        } else if (result.code === "NOT_ALLOWED" || result.code === "NOT_FOUND" || result.code === "INVALID_STATUS") {
          // The trip has finished or is no longer this driver's: stop at once.
          stop("ended");
        } else setState(navigator.onLine ? "error" : "offline");
      },
      (problem) => {
        if (problem.code === problem.PERMISSION_DENIED) stop("denied");
        else setState("weak");
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
    );
  }

  const Icon = state === "offline" ? WifiOff : state === "weak" ? SignalLow : sharing ? LocateFixed : LocateOff;
  return (
    <div className="rounded-2xl border border-line bg-black/15 p-4" aria-live="polite">
      <div className="flex flex-wrap items-center gap-3">
        <Icon aria-hidden="true" className={`size-6 shrink-0 ${state === "offline" || state === "weak" ? "text-[#ffb86b]" : sharing ? "animate-pulse text-[#7be8a4]" : "text-muted"}`} />
        <p className="min-w-0 flex-1">
          {t(state)}
          {lastSent && sharing && <span className="block text-sm text-muted">{t("last", { time: lastSent.toLocaleTimeString() })}</span>}
        </p>
        {sharing
          ? <button type="button" onClick={() => stop()} className="button button-quiet min-h-12">{t("stop")}</button>
          : <button type="button" onClick={start} className="button min-h-12">{t("start")}</button>}
      </div>
      <p className="mt-2 text-sm text-muted">{t("note", { seconds: Math.round(everyMs / 1000) })}</p>
    </div>
  );
}
