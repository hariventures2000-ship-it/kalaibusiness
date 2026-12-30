"use client";

import { ArrowLeft, ArrowRight, Check, Clock, LoaderCircle, MapPinPlus, Plane, Route, Trash2, Repeat, CalendarDays, Timer, Mountain } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { createBooking, quoteTrip } from "@/actions/booking";
import { useRouter } from "@/i18n/navigation";
import { chargedKm, distanceBasis, fromIndiaTime, tripTypes, type Fare, type PaymentMethod, type RouteSummary, type TripDetails, type TripType, type Vehicle } from "@/lib/booking";
import { buttonClass } from "../ui/Button";
import { Field, FormMessage, TextField } from "../ui/Form";
import { SiteLink } from "../ui/SiteLink";
import { FareBreakdown } from "./FareBreakdown";
import { PlaceField } from "./PlaceField";
import { VehiclePicker } from "./VehiclePicker";

interface BookingWizardProps {
  vehicles: Vehicle[];
  person: { name: string; phone: string; email: string };
  cashEnabled: boolean;
  /** Online payment is switched on by the company and Razorpay is set up. */
  onlineEnabled: boolean;
  airportEnabled: boolean;
  /** Trip types staff have switched off. */
  disabledTripTypes: string[];
  /** Shown before the customer confirms. The database applies the same rules. */
  policy: { payment: "full" | "advance" | "after_confirmation"; advancePercent: number; cutoffHours: number; cancellationFeePercent: number };
  /** Google Maps is set up, so addresses can be searched and routes measured. */
  mapsEnabled: boolean;
  /** Earliest and latest selectable pickup, as date-field values in India time. */
  earliest: string;
  latest: string;
}

type Errors = Record<string, string>;
const [TRIP, JOURNEY, VEHICLE, FARE, REVIEW] = [0, 1, 2, 3, 4];
const MAX_STOPS = 5;

/** Which step holds each field, so a problem found later sends the customer back to it. */
const fieldStep: Record<string, number> = {
  tripType: TRIP,
  pickup: JOURNEY, drop: JOURNEY, start: JOURNEY, end: JOURNEY, distance: JOURNEY, stops: JOURNEY, luggage: JOURNEY, passengers: JOURNEY,
  vehicleId: VEHICLE,
  name: FARE, phone: FARE, email: FARE, requirements: FARE,
  payment: REVIEW,
};

const tripIcons: Record<TripType, typeof Route> = {
  one_way: Route, round_trip: Repeat, local_rental: Timer, outstation: Mountain, multi_day: CalendarDays, airport: Plane,
};

const measuredTypes: TripType[] = ["one_way", "round_trip", "outstation", "airport"];

/**
 * Trip type, journey, vehicle, fare and contact, review. Prices, distances and availability
 * always come from the server; nothing the browser works out is trusted.
 */
export function BookingWizard({
  vehicles, person, cashEnabled, onlineEnabled, airportEnabled, disabledTripTypes, policy, mapsEnabled, earliest, latest,
}: BookingWizardProps) {
  const t = useTranslations("booking");
  const format = useFormatter();
  const router = useRouter();
  const steps = t.raw("steps") as string[];
  const [step, setStep] = useState(TRIP);
  const [trip, setTrip] = useState<TripDetails>({
    vehicleId: "", tripType: "one_way", pickup: "", drop: "", pickupPlaceId: "", dropPlaceId: "", stops: [], luggage: "",
    start: "", end: "", distance: "", passengers: "1", ...person, requirements: "", payment: "pay_later",
  });
  const [fare, setFare] = useState<Fare | null>(null);
  const [route, setRoute] = useState<RouteSummary | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState<string>();
  const [working, startWork] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const moved = useRef(false);
  const [sessionToken] = useState(() => crypto.randomUUID());
  // The same booking keeps the same id, so pressing twice or retrying never books twice.
  const request = useRef({ id: "", content: "" });
  const vehicle = vehicles.find((item) => item.id === trip.vehicleId);
  const types = tripTypes.filter((type) => (type !== "airport" || airportEnabled) && !disabledTripTypes.includes(type));
  const isOneWay = trip.tripType === "one_way" || trip.tripType === "airport";
  const canMeasure = mapsEnabled && measuredTypes.includes(trip.tripType);
  // One way pays the driver's return; two-way trip and outstation are there and back (chargedLegs).
  const basis = distanceBasis(trip.tripType);
  const typedKm = trip.distance ? Number(trip.distance) : null;
  const charged = route ? route.distanceKm : chargedKm(trip.tripType, typedKm);
  const allChosen = Boolean(trip.pickupPlaceId && trip.dropPlaceId && trip.stops.every((stop) => stop.placeId));
  const payments: PaymentMethod[] = ["pay_later", ...(cashEnabled ? ["cash" as const] : []), ...(onlineEnabled ? ["online" as const] : [])];

  useEffect(() => {
    if (!moved.current) return;
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    if (Object.keys(errors).length) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  function go(next: number) {
    moved.current = true;
    setProblem(undefined);
    setErrors({});
    setStep(next);
  }

  const set = (field: keyof TripDetails) => (event: { target: { value: string } }) =>
    setTrip((current) => ({ ...current, [field]: event.target.value }));

  function fail(result: { code: string; errors?: Errors }) {
    const fields = Object.keys(result.errors ?? {});
    const target = Math.min(...fields.map((field) => fieldStep[field] ?? step), step);
    if (target !== step) {
      moved.current = true;
      setStep(target);
    }
    setErrors(result.errors ?? {});
    setProblem(result.code);
  }

  /** Quick checks for the customer's convenience; the server repeats every one. */
  function checkJourney(): Errors {
    const found: Errors = {};
    if (trip.pickup.trim().length < 3) found.pickup = "pickup";
    if (trip.drop.trim().length < 3) found.drop = "drop";
    if (trip.stops.some((stop) => stop.text.trim().length > 0 && stop.text.trim().length < 3)) found.stops = "stops";
    const start = fromIndiaTime(trip.start);
    if (!start) found.start = "start";
    if (!isOneWay) {
      const end = fromIndiaTime(trip.end);
      if (!end || (start && end <= start)) found.end = "end";
    }
    if (trip.distance && !/^\d{1,5}$/.test(trip.distance)) found.distance = "distance";
    if (!/^\d+$/.test(trip.passengers) || Number(trip.passengers) < 1) found.passengers = "passengers";
    if (trip.luggage && !/^\d{1,3}$/.test(trip.luggage)) found.luggage = "luggage";
    return found;
  }

  function checkPeople(): Errors {
    const found: Errors = {};
    if (trip.name.trim().length < 2) found.name = "name";
    if (trip.phone.replace(/\D/g, "").length < 7) found.phone = "phone";
    if (!/^\S+@\S+\.\S+$/.test(trip.email.trim())) found.email = "email";
    return found;
  }

  function quote(details: TripDetails) {
    setProblem(undefined);
    setErrors({});
    startWork(async () => {
      try {
        const result = await quoteTrip(details);
        if (!result.ok) return fail(result);
        setFare(result.fare);
        setRoute(result.route);
        go(FARE);
      } catch {
        setProblem("GENERIC");
      }
    });
  }

  function submitStep(event: FormEvent) {
    event.preventDefault();
    if (working) return;
    setProblem(undefined);
    if (step === JOURNEY) {
      const found = checkJourney();
      if (Object.keys(found).length) return setErrors(found);
      return go(VEHICLE);
    }
    if (step === FARE) {
      const found = checkPeople();
      if (Object.keys(found).length) return setErrors(found);
      if (!payments.includes(trip.payment)) setTrip((current) => ({ ...current, payment: "pay_later" }));
      return go(REVIEW);
    }
    if (step !== REVIEW) return;
    startWork(async () => {
      try {
        const content = JSON.stringify(trip);
        if (request.current.content !== content) request.current = { id: crypto.randomUUID(), content };
        const result = await createBooking(request.current.id, trip);
        if (result.ok) router.push(`/dashboard/travels/${result.reference}?new=1`);
        else fail(result);
      } catch {
        setProblem("GENERIC");
      }
    });
  }

  const dateTime = (value: Date) => format.dateTime(value, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  const hoursAndMinutes = (minutes: number) =>
    minutes >= 60 ? t("review.hoursMinutes", { hours: Math.floor(minutes / 60), minutes: minutes % 60 }) : t("review.minutes", { count: minutes });

  function reviewRows(): [string, ReactNode][] {
    const start = fromIndiaTime(trip.start);
    const stops = trip.stops.map((stop) => stop.text.trim()).filter(Boolean);
    const rows: [string, ReactNode][] = [
      [t("journey.type"), t(`tripTypes.${trip.tripType}`)],
      [t("review.vehicle"), vehicle?.name],
      [t("review.route"), t("review.routeValue", { pickup: trip.pickup, drop: trip.drop })],
      [t("review.stops"), stops.length > 0 && stops.join(" → ")],
      [t("review.start"), start && dateTime(start)],
      [t(isOneWay ? "review.endEstimated" : "review.end"), fare?.ends_at && dateTime(new Date(fare.ends_at))],
      [t("review.distance"), charged != null && <>{t(route ? "review.kmMeasured" : "review.km", { count: charged })}{basis && <span className="block text-sm text-muted">{t(`review.${basis}`, { km: Math.round(charged / 2) })}</span>}</>],
      [t("review.duration"), route && hoursAndMinutes(route.durationMinutes)],
      [t("review.passengers"), trip.passengers],
      [t("review.luggage"), trip.luggage && t("review.bags", { count: Number(trip.luggage) })],
      [t("review.contact"), <>{trip.name}<br />{trip.phone}<br />{trip.email}</>],
      [t("review.requirements"), trip.requirements],
    ];
    return rows.filter(([, value]) => Boolean(value));
  }

  const titles = [t("tripType.title"), t("journey.title"), t("vehicle.title"), t("fare.stepTitle"), t("review.title")];
  const mapPreview = route && `/api/maps/preview?${new URLSearchParams({ p: route.polyline, a: route.pickup.join(","), b: route.drop.join(",") })}`;

  return (
    <div>
      <ol aria-label={t("stepOf", { current: step + 1, total: steps.length })} className="mb-8 grid grid-cols-5 gap-2 sm:gap-3">
        {steps.map((name, index) => (
          <li key={name} aria-current={index === step ? "step" : undefined} className={index <= step ? "text-fg" : "text-muted"}>
            <span className={`block h-1.5 rounded-full transition-colors duration-500 ${index <= step ? "bg-cyan" : "bg-white/15"}`} />
            <span className="mt-2 hidden items-center gap-1.5 text-sm sm:flex">
              {index < step && <Check aria-hidden="true" className="size-4 shrink-0 text-cyan" />}
              <span className="truncate">{name}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="-mt-5 mb-6 text-sm text-muted sm:hidden">{t("stepOf", { current: step + 1, total: steps.length })} · {steps[step]}</p>

      <h2 ref={heading} tabIndex={-1} className="card-title mb-5 text-2xl outline-none sm:text-3xl">{titles[step]}</h2>

      {step === TRIP && types.length === 0 && <p className="text-muted">{t("tripType.none")}</p>}
      {step === TRIP && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {types.map((type) => {
            const Icon = tripIcons[type];
            const selected = trip.tripType === type;
            return (
              <li key={type}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setTrip((current) => ({ ...current, tripType: type }));
                    go(JOURNEY);
                  }}
                  className={`surface flex h-full w-full items-start gap-4 rounded-2xl p-5 text-left transition-colors hover:border-cyan/60 ${selected ? "!border-cyan" : ""}`}
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-cyan/12 text-cyan"><Icon aria-hidden="true" className="size-5" /></span>
                  <span className="min-w-0">
                    <span className="block font-semibold">{t(`tripTypes.${type}`)}</span>
                    <span className="mt-1 block text-[0.95rem] text-muted">{t(`tripTypeHints.${type}`)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {step === VEHICLE && (
        <>
          <VehiclePicker
            vehicles={vehicles}
            selected={trip.vehicleId}
            minSeats={Number(trip.passengers) || 1}
            onChoose={({ id }) => {
              const next = { ...trip, vehicleId: id };
              setTrip(next);
              quote(next);
            }}
          />
          <div className="mt-6 grid gap-4">
            {working && <p role="status" className="flex items-center gap-2 text-muted"><LoaderCircle aria-hidden="true" className="size-5 animate-spin" /> {t("fare.working")}</p>}
            <FormMessage code={problem} />
            <button type="button" disabled={working} onClick={() => go(JOURNEY)} className={buttonClass("glass", "justify-self-start")}>
              <ArrowLeft aria-hidden="true" className="size-4" /> {t("back")}
            </button>
          </div>
        </>
      )}

      {(step === JOURNEY || step === FARE || step === REVIEW) && (
        <form ref={form} onSubmit={submitStep} noValidate className="surface rounded-3xl p-5 sm:p-8">
          <div className="relative grid gap-5 sm:grid-cols-2">
            {step === JOURNEY && (
              <>
                <PlaceField
                  label={t("journey.pickup")}
                  value={{ text: trip.pickup, placeId: trip.pickupPlaceId }}
                  onChange={({ text, placeId }) => setTrip((current) => ({ ...current, pickup: text, pickupPlaceId: placeId }))}
                  search={mapsEnabled}
                  sessionToken={sessionToken}
                  hint={mapsEnabled ? t("journey.searchHint") : undefined}
                  error={errors.pickup}
                />
                <PlaceField
                  label={t("journey.drop")}
                  value={{ text: trip.drop, placeId: trip.dropPlaceId }}
                  onChange={({ text, placeId }) => setTrip((current) => ({ ...current, drop: text, dropPlaceId: placeId }))}
                  search={mapsEnabled}
                  sessionToken={sessionToken}
                  error={errors.drop}
                />
                <fieldset className="sm:col-span-2">
                  <legend className="mb-2 font-medium">{t("journey.stops")}</legend>
                  {trip.stops.length > 0 && (
                    <ol className="mb-3 grid gap-3">
                      {trip.stops.map((stop, index) => (
                        <li key={index} className="flex items-end gap-2">
                          <PlaceField
                            className="min-w-0 flex-1"
                            label={t("journey.stop", { number: index + 1 })}
                            value={stop}
                            onChange={(value) => setTrip((current) => ({ ...current, stops: current.stops.map((item, at) => (at === index ? value : item)) }))}
                            search={mapsEnabled}
                            sessionToken={sessionToken}
                          />
                          <button
                            type="button"
                            onClick={() => setTrip((current) => ({ ...current, stops: current.stops.filter((_, at) => at !== index) }))}
                            className="grid size-12 shrink-0 place-items-center rounded-xl border border-line text-muted hover:border-[#ff6b7a] hover:text-[#ff6b7a]"
                          >
                            <Trash2 aria-hidden="true" className="size-4" />
                            <span className="sr-only">{t("journey.removeStop", { number: index + 1 })}</span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
                  {errors.stops && <FormMessage code={errors.stops} />}
                  {trip.stops.length < MAX_STOPS && (
                    <button
                      type="button"
                      onClick={() => setTrip((current) => ({ ...current, stops: [...current.stops, { text: "", placeId: "" }] }))}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-dashed border-line px-4 text-muted hover:border-cyan hover:text-fg"
                    >
                      <MapPinPlus aria-hidden="true" className="size-4" /> {t("journey.addStop")}
                    </button>
                  )}
                </fieldset>
                <TextField label={t("journey.start")} hint={t("journey.timezone")} type="datetime-local" min={earliest} max={latest} value={trip.start} onChange={set("start")} required error={errors.start} />
                {isOneWay ? <div className="hidden sm:block" /> : (
                  <TextField label={t("journey.end")} type="datetime-local" min={trip.start || earliest} value={trip.end} onChange={set("end")} required error={errors.end} />
                )}
                <TextField label={t("passengers.count")} type="number" inputMode="numeric" min={1} max={80} value={trip.passengers} onChange={set("passengers")} required error={errors.passengers} />
                <TextField label={t("journey.luggage")} hint={t("journey.luggageHint")} type="number" inputMode="numeric" min={0} max={100} value={trip.luggage} onChange={set("luggage")} error={errors.luggage} />
                {canMeasure && allChosen ? (
                  <p className="flex items-start gap-2 text-[0.95rem] text-muted sm:col-span-2"><Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-cyan" /> {t("journey.willMeasure")}</p>
                ) : (
                  <TextField label={t(basis ? "journey.distanceOneWay" : "journey.distance")} hint={`${t(canMeasure ? "journey.distanceHintMaps" : "journey.distanceHint")}${basis ? ` ${t(`journey.${basis}`)}` : ""}`} inputMode="numeric" value={trip.distance} onChange={set("distance")} maxLength={5} error={errors.distance} />
                )}
              </>
            )}

            {step === FARE && fare && (
              <>
                <div className="grid content-start gap-4 sm:col-span-2 lg:col-span-1">
                  <div className="rounded-2xl border border-line bg-black/20 p-5">
                    <h3 className="card-title mb-3 text-lg">{t(fare.status === "manual" ? "fare.manualTitle" : "fare.title")}</h3>
                    <FareBreakdown fare={fare} distance={charged} />
                  </div>
                  {route && (
                    <div className="overflow-hidden rounded-2xl border border-line bg-black/20">
                      {mapPreview && (
                        // eslint-disable-next-line @next/next/no-img-element -- drawn by this site's own map endpoint
                        <img src={mapPreview} alt={t("fare.mapAlt", { pickup: trip.pickup, drop: trip.drop })} width={640} height={360} className="aspect-video w-full bg-[#151a36] object-cover" />
                      )}
                      <p className="flex flex-wrap gap-x-5 gap-y-1 p-4 text-[0.95rem]">
                        <span><span className="text-muted">{t("review.distance")}:</span> {t("review.kmMeasured", { count: route.distanceKm })}{basis && ` (${t(`review.${basis}`, { km: Math.round(route.distanceKm / 2) })})`}</span>
                        <span><span className="text-muted">{t("review.duration")}:</span> {hoursAndMinutes(route.durationMinutes)}</span>
                      </p>
                    </div>
                  )}
                </div>
                <div className="grid content-start gap-5 sm:col-span-2 lg:col-span-1">
                  <h3 className="card-title text-lg">{t("passengers.title")}</h3>
                  <TextField label={t("passengers.name")} autoComplete="name" value={trip.name} onChange={set("name")} maxLength={80} required error={errors.name} />
                  <TextField label={t("passengers.phone")} type="tel" autoComplete="tel" value={trip.phone} onChange={set("phone")} maxLength={24} required error={errors.phone} />
                  <TextField label={t("passengers.email")} type="email" autoComplete="email" value={trip.email} onChange={set("email")} maxLength={254} required error={errors.email} />
                  <Field label={t("passengers.requirements")} hint={t("passengers.requirementsHint")} error={errors.requirements}>
                    {(props) => <textarea {...props} rows={3} maxLength={1000} value={trip.requirements} onChange={set("requirements")} />}
                  </Field>
                </div>
              </>
            )}

            {step === REVIEW && fare && (
              <>
                <dl className="divide-y divide-line sm:col-span-2 lg:col-span-1">
                  {reviewRows().map(([label, value]) => (
                    <div key={label} className="grid grid-cols-[minmax(6.5rem,0.6fr)_1fr] gap-4 py-2.5">
                      <dt className="text-muted">{label}</dt>
                      <dd className="min-w-0 break-words">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="sm:col-span-2 lg:col-span-1">
                  <div className="rounded-2xl border border-line bg-black/20 p-5">
                    <h3 className="card-title mb-3 text-lg">{t(fare.status === "manual" ? "fare.manualTitle" : "fare.title")}</h3>
                    <FareBreakdown fare={fare} distance={charged} />
                  </div>
                  {payments.length > 1 && (
                    <fieldset className="mt-5">
                      <legend className="mb-2 font-medium">{t("review.payment")}</legend>
                      <div className="grid gap-2">
                        {payments.map((method) => (
                          <label key={method} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-line px-4 py-3 has-checked:border-cyan has-checked:bg-cyan/6">
                            <input type="radio" name="payment" checked={trip.payment === method} onChange={() => setTrip({ ...trip, payment: method })} className="mt-1 size-4 accent-violet" />
                            <span>
                              <span className="block">{t(`payment.${method}`)}</span>
                              <span className="block text-sm text-muted">
                                {method === "online"
                                  ? policy.payment === "after_confirmation" || !route || fare.status === "manual"
                                    ? t("review.onlineLater")
                                    : policy.payment === "advance" ? t("review.onlineAdvance", { percent: policy.advancePercent }) : t("review.onlineNow")
                                  : t(`review.paymentHints.${method}`)}
                              </span>
                            </span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}
                  <div className="mt-5 space-y-2 rounded-2xl border border-line p-4 text-[0.95rem] text-muted">
                    <h3 className="font-semibold text-fg">{t("review.policyTitle")}</h3>
                    <p>{t("review.note")}</p>
                    <p>
                      {policy.cancellationFeePercent > 0
                        ? t("review.cancellationFee", { hours: policy.cutoffHours, percent: policy.cancellationFeePercent })
                        : t("review.cancellationFree", { hours: policy.cutoffHours })}
                    </p>
                  </div>
                </div>
              </>
            )}

            <div className="grid gap-5 sm:col-span-2">
              <FormMessage code={problem} />
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap">
                <button type="button" disabled={working} onClick={() => go(step - 1)} className={buttonClass("glass")}>
                  <ArrowLeft aria-hidden="true" className="size-4" /> {t(step === REVIEW ? "review.edit" : "back")}
                </button>
                <SiteLink href="/dashboard/travels" className={buttonClass("glass")}>{t("review.cancel")}</SiteLink>
                <button type="submit" disabled={working} className={buttonClass("primary", "disabled:opacity-70 sm:ml-auto")}>
                  {working && <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />}
                  {step === REVIEW ? t(working ? "review.confirming" : "review.confirm") : <>{t("next")} {!working && <ArrowRight aria-hidden="true" className="size-4" />}</>}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
