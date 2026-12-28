"use client";

import { BatteryLow, BatteryMedium, CircleAlert, LoaderCircle, LocateFixed, LocateOff, Satellite, ShieldCheck, Smartphone, Wifi, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { endDuty, reportLocations, startDuty, type TrackingState } from "@/actions/tracking";

type Point = { lat: number; lng: number; at: string; accuracy: number | null; heading: number | null; speed: number | null; altitude: number | null };
type Signal = "none" | "good" | "fair" | "weak";
type Permission = "granted" | "prompt" | "denied" | "unknown";

/** The background-location plugin of the installed driver app (Capacitor). Absent in a normal browser. */
interface NativeLocation { latitude: number; longitude: number; accuracy: number; altitude: number | null; bearing: number | null; speed: number | null; time: number | null }
interface NativeTracker {
  addWatcher(options: Record<string, unknown>, callback: (location?: NativeLocation, error?: { code?: string; message?: string }) => void): Promise<string>;
  removeWatcher(options: { id: string }): Promise<void>;
  openSettings(): Promise<void>;
}
type CapacitorGlobal = { getPlatform?: () => string; isNativePlatform?: () => boolean; Plugins?: { BackgroundGeolocation?: NativeTracker }; registerPlugin?: (name: string) => NativeTracker };
const capacitor = () => (globalThis as { Capacitor?: CapacitorGlobal }).Capacitor;
/** The plugin as the native bridge exposes it, or through registerPlugin where the bridge provides that. */
const nativeTracker = (): NativeTracker | undefined => {
  const cap = capacitor();
  if (!cap || cap.isNativePlatform?.() === false) return undefined;
  return cap.Plugins?.BackgroundGeolocation ?? cap.registerPlugin?.("BackgroundGeolocation");
};
const platform = (): "web" | "android" | "ios" => {
  const name = capacitor()?.getPlatform?.();
  return name === "android" || name === "ios" ? name : "web";
};

const DEVICE_KEY = "kalai-driver-device";
const QUEUE_KEY = "kalai-driver-queue";
const QUEUE_MAX = 600;
/** Answers that mean this phone must stop sending at once. */
const STOP_CODES = ["NOT_ON_DUTY", "DEVICE_REPLACED", "TRACKING_DISABLED", "NOT_ALLOWED"];

function deviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id || !/^[A-Za-z0-9-]{16,64}$/.test(id)) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}
const readQueue = (): Point[] => {
  try {
    const value = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};
const writeQueue = (points: Point[]) => localStorage.setItem(QUEUE_KEY, JSON.stringify(points.slice(-QUEUE_MAX)));
const signalOf = (accuracy: number | null): Signal => accuracy == null ? "none" : accuracy <= 50 ? "good" : accuracy <= 150 ? "fair" : "weak";

const onlineStore = {
  subscribe: (notify: () => void) => {
    window.addEventListener("online", notify);
    window.addEventListener("offline", notify);
    return () => {
      window.removeEventListener("online", notify);
      window.removeEventListener("offline", notify);
    };
  },
  get: () => navigator.onLine,
  server: () => true,
};

/**
 * Duty and location for the whole driver app. Nothing is tracked until the driver goes on duty
 * and agrees; it stops when they go off duty, when the office ends the shift, or when this phone
 * is replaced. Readings are real, queued while offline, and sent in small batches. In the installed
 * app a background service keeps sending with a visible notification; in a browser the page must stay open.
 */
export function DutyTracker({ initial }: { initial: TrackingState | null }) {
  const t = useTranslations("tracking");
  const errors = useTranslations("errors");
  const online = useSyncExternalStore(onlineStore.subscribe, onlineStore.get, onlineStore.server);
  const [state, setState] = useState(initial);
  const [watching, setWatching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [permission, setPermission] = useState<Permission>("unknown");
  const [signal, setSignal] = useState<Signal>("none");
  const [lastSent, setLastSent] = useState<Date | null>(null);
  const [queued, setQueued] = useState(0);
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(null);
  const [isNative, setIsNative] = useState(false);
  const [thisPhone, setThisPhone] = useState<string | null>(null);
  const [everySeconds, setEverySeconds] = useState(initial?.interval ?? 45);

  const stopWatch = useRef<(() => void) | null>(null);
  const lastQueued = useRef(0);
  const intervalMs = useRef((initial?.interval ?? 45) * 1000);
  const flushing = useRef(false);
  const wakeLock = useRef<{ release(): Promise<void> } | null>(null);

  const initialDevice = initial?.session?.device ?? null;
  const onDutyHere = Boolean(state?.session && thisPhone && state.session.device === thisPhone);
  const onDutyElsewhere = Boolean(state?.session && thisPhone && state.session.device !== thisPhone);

  const stopWatching = useCallback(() => {
    stopWatch.current?.();
    stopWatch.current = null;
    setWatching(false);
    void wakeLock.current?.release().catch(() => undefined);
    wakeLock.current = null;
  }, []);

  const flush = useCallback(async () => {
    if (flushing.current || !navigator.onLine) return;
    const queue = readQueue();
    if (queue.length === 0) return;
    flushing.current = true;
    try {
      const batch = queue.slice(0, 60);
      const result = await reportLocations({ device: deviceId(), points: batch }).catch(() => null);
      if (!result) return; // No connection: keep everything and try again.
      if (result.ok) {
        writeQueue(readQueue().slice(batch.length));
        intervalMs.current = Math.max(5, result.interval) * 1000;
        setEverySeconds(Math.max(5, result.interval));
        setLastSent(new Date());
        setProblem(null);
      } else if (STOP_CODES.includes(result.code)) {
        writeQueue([]);
        stopWatching();
        setProblem(result.code);
        setState((current) => current && { ...current, session: null });
      } else if (result.code === "INVALID_INPUT") {
        writeQueue(readQueue().slice(batch.length)); // Never block the queue on a reading the server cannot use.
      } else setProblem(result.code);
    } finally {
      flushing.current = false;
      setQueued(readQueue().length);
    }
  }, [stopWatching]);

  const record = useCallback((point: Point) => {
    setSignal(signalOf(point.accuracy));
    const now = Date.now();
    if (now - lastQueued.current < intervalMs.current * 0.9) return;
    lastQueued.current = now;
    writeQueue([...readQueue(), point]);
    setQueued(readQueue().length);
    void flush();
  }, [flush]);

  const startWatching = useCallback(async () => {
    if (stopWatch.current) return;
    const native = nativeTracker();
    if (native) {
      // Android shows a persistent notification while this runs; iOS shows its location indicator.
      const id = await native.addWatcher({
        backgroundTitle: t("notificationTitle"), backgroundMessage: t("notificationText"),
        requestPermissions: true, stale: false, distanceFilter: 10,
      }, (location, error) => {
        if (error) {
          if (error.code === "NOT_AUTHORIZED") {
            setPermission("denied");
            stopWatching();
          } else setSignal("none");
          return;
        }
        if (!location) return;
        setPermission("granted");
        record({
          lat: Number(location.latitude.toFixed(6)), lng: Number(location.longitude.toFixed(6)),
          at: new Date(location.time ?? Date.now()).toISOString(),
          accuracy: Number.isFinite(location.accuracy) ? Math.round(location.accuracy) : null,
          heading: location.bearing != null && Number.isFinite(location.bearing) ? Math.round(location.bearing) % 360 : null,
          speed: location.speed != null && Number.isFinite(location.speed) && location.speed >= 0 ? Math.round(location.speed * 3.6) : null,
          altitude: location.altitude != null && Number.isFinite(location.altitude) ? Math.round(location.altitude) : null,
        });
      });
      stopWatch.current = () => void native.removeWatcher({ id }).catch(() => undefined);
    } else {
      if (!("geolocation" in navigator)) {
        setProblem("UNSUPPORTED");
        return;
      }
      const id = navigator.geolocation.watchPosition(({ coords, timestamp }) => {
        setPermission("granted");
        record({
          lat: Number(coords.latitude.toFixed(6)), lng: Number(coords.longitude.toFixed(6)), at: new Date(timestamp).toISOString(),
          accuracy: Number.isFinite(coords.accuracy) ? Math.round(coords.accuracy) : null,
          heading: coords.heading != null && Number.isFinite(coords.heading) ? Math.round(coords.heading) % 360 : null,
          speed: coords.speed != null && Number.isFinite(coords.speed) ? Math.round(coords.speed * 3.6) : null,
          altitude: coords.altitude != null && Number.isFinite(coords.altitude) ? Math.round(coords.altitude) : null,
        });
      }, (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setPermission("denied");
          stopWatching();
        } else setSignal("none");
      }, { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 });
      stopWatch.current = () => navigator.geolocation.clearWatch(id);
      // In a browser, keeping the screen on is the only way to keep the page sending.
      const nav = navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> } };
      nav.wakeLock?.request("screen").then((lock) => { wakeLock.current = lock; }).catch(() => undefined);
    }
    setWatching(true);
  }, [record, stopWatching, t]);

  // Once in the browser: this phone's id, the platform, permission, battery, and resume a shift that is already open here.
  useEffect(() => {
    const id = deviceId();
    let permissionStatus: PermissionStatus | null = null;
    Promise.resolve().then(() => {
      setThisPhone(id);
      setIsNative(Boolean(nativeTracker()));
      setQueued(readQueue().length);
      if (initialDevice === id) void startWatching();
    });
    navigator.permissions?.query({ name: "geolocation" }).then((status) => {
      permissionStatus = status;
      setPermission(status.state as Permission);
      status.onchange = () => setPermission(status.state as Permission);
    }).catch(() => undefined);
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener(type: string, fn: () => void): void }> };
    nav.getBattery?.().then((b) => {
      const update = () => setBattery({ level: b.level, charging: b.charging });
      update();
      b.addEventListener("levelchange", update);
      b.addEventListener("chargingchange", update);
    }).catch(() => undefined);
    return () => {
      if (permissionStatus) permissionStatus.onchange = null;
    };
  }, [initialDevice, startWatching]);

  // Send what is waiting every few seconds, when the connection returns, and when the page is shown again.
  useEffect(() => {
    if (!watching) return;
    const timer = window.setInterval(() => void flush(), 5_000);
    const again = () => {
      void flush();
      if (document.visibilityState === "visible" && !wakeLock.current && !nativeTracker()) {
        (navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock
          ?.request("screen").then((lock) => { wakeLock.current = lock; }).catch(() => undefined);
      }
    };
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [watching, flush]);

  useEffect(() => () => stopWatch.current?.(), []);

  async function goOnDuty() {
    if (!consent) return;
    setBusy(true);
    setProblem(null);
    const result = await startDuty({ device: deviceId(), platform: platform(), name: navigator.userAgent.slice(0, 80), version: "web-1", consent: true })
      .catch(() => ({ ok: false as const, code: "NETWORK" }));
    setBusy(false);
    if (!result.ok) return setProblem(result.code);
    setAsking(false);
    setState(result.state);
    intervalMs.current = result.state.interval * 1000;
    setEverySeconds(result.state.interval);
    lastQueued.current = 0;
    await startWatching();
  }

  async function goOffDuty() {
    setBusy(true);
    await flush();
    const result = await endDuty().catch(() => ({ ok: false as const, code: "NETWORK" }));
    setBusy(false);
    if (!result.ok) return setProblem(result.code);
    stopWatching();
    writeQueue([]);
    setQueued(0);
    setState(result.state);
  }

  if (!state || !state.can_work) return null;
  if (!state.enabled) {
    return <p className="mb-5 rounded-2xl border border-line bg-black/15 p-4 text-muted">{t("disabled")}</p>;
  }

  const live = onDutyHere && watching;
  const message = problem ? (errors.has(problem) ? errors(problem) : t.has(`problems.${problem}`) ? t(`problems.${problem}`) : errors("GENERIC")) : null;
  return (
    <section aria-label={t("label")} className={`mb-6 rounded-2xl border p-4 sm:p-5 ${live ? "border-[#7be8a4]/40 bg-[#7be8a4]/8" : "border-line bg-black/15"}`}>
      <div className="flex flex-wrap items-center gap-3">
        {live ? <LocateFixed aria-hidden="true" className="size-6 shrink-0 animate-pulse text-[#7be8a4]" /> : <LocateOff aria-hidden="true" className="size-6 shrink-0 text-muted" />}
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="font-semibold">{live ? t("onDuty") : onDutyHere ? t("resuming") : onDutyElsewhere ? t("elsewhere") : t("offDuty")}</p>
          <p className="text-sm text-muted">
            {live ? t(state.trip ? "sendingTrip" : "sendingDuty", { seconds: everySeconds, reference: state.trip?.reference ?? "" }) : t("offText")}
          </p>
        </div>
        {onDutyHere ? (
          <button type="button" onClick={goOffDuty} disabled={busy} className="button button-quiet min-h-12">
            {busy && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />} {t("stop")}
          </button>
        ) : (
          <button type="button" onClick={() => setAsking(true)} disabled={busy || asking} className="button min-h-12">
            {onDutyElsewhere ? t("useThisPhone") : t("start")}
          </button>
        )}
      </div>

      {asking && !onDutyHere && (
        <div className="mt-4 rounded-xl border border-line bg-black/20 p-4">
          <p className="flex items-center gap-2 font-semibold"><ShieldCheck aria-hidden="true" className="size-5 text-[#7be8a4]" /> {t("consentTitle")}</p>
          <ul className="mt-2 grid list-disc gap-1 pl-5 text-sm text-muted">
            <li>{t("consentWhat")}</li>
            <li>{t("consentWho")}</li>
            <li>{t("consentWhen")}</li>
            <li>{isNative ? t("consentNative") : t("consentBrowser")}</li>
          </ul>
          <label className="mt-3 flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="size-5" />
            <span>{t("consentAgree")}</span>
          </label>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" onClick={goOnDuty} disabled={!consent || busy} className="button min-h-12">
              {busy && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />} {t("confirmStart")}
            </button>
            <button type="button" onClick={() => setAsking(false)} className="button button-quiet min-h-12">{t("cancel")}</button>
          </div>
        </div>
      )}

      {(onDutyHere || watching) && (
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div className="flex items-center gap-2"><ShieldCheck aria-hidden="true" className={`size-4 ${permission === "denied" ? "text-[#ff8a96]" : "text-muted"}`} /><dt className="sr-only">{t("permission")}</dt><dd>{t(`permissions.${permission}`)}</dd></div>
          <div className="flex items-center gap-2"><Satellite aria-hidden="true" className={`size-4 ${signal === "weak" || signal === "none" ? "text-[#ffb86b]" : "text-muted"}`} /><dt className="sr-only">{t("gps")}</dt><dd>{t(`signals.${signal}`)}</dd></div>
          <div className="flex items-center gap-2">{online ? <Wifi aria-hidden="true" className="size-4 text-muted" /> : <WifiOff aria-hidden="true" className="size-4 text-[#ffb86b]" />}<dt className="sr-only">{t("network")}</dt><dd>{online ? (queued > 0 ? t("queued", { count: queued }) : t("online")) : t("offline", { count: queued })}</dd></div>
          <div className="flex items-center gap-2"><Smartphone aria-hidden="true" className="size-4 text-muted" /><dt className="sr-only">{t("lastSentLabel")}</dt><dd>{lastSent ? t("lastSent", { time: lastSent.toLocaleTimeString() }) : t("notSentYet")}</dd></div>
          {battery && (
            <div className="col-span-2 flex items-center gap-2 sm:col-span-4">
              {battery.level < 0.2 && !battery.charging ? <BatteryLow aria-hidden="true" className="size-4 text-[#ffb86b]" /> : <BatteryMedium aria-hidden="true" className="size-4 text-muted" />}
              <dt className="sr-only">{t("battery")}</dt>
              <dd>{t(battery.level < 0.2 && !battery.charging ? "batteryLow" : "batteryOk", { percent: Math.round(battery.level * 100) })}</dd>
            </div>
          )}
        </dl>
      )}
      {live && !isNative && <p className="mt-3 text-sm text-[#ffcf99]">{t("browserLimit")}</p>}
      {permission === "denied" && <p role="alert" className="mt-3 flex items-start gap-2 text-sm text-[#ff8a96]"><CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> {t("deniedHelp")}</p>}
      {message && <p role="alert" className="mt-3 flex items-start gap-2 text-sm text-[#ff8a96]"><CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> {message}</p>}
    </section>
  );
}
