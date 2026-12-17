"use client";

import { ArrowLeft, ArrowRight, Check, LoaderCircle } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { createBooking, quoteTrip } from "@/actions/booking";
import { useRouter } from "@/i18n/navigation";
import { fromIndiaTime, tripTypes, type Fare, type TripDetails, type TripType, type Vehicle } from "@/lib/booking";
import { buttonClass } from "../ui/Button";
import { Field, FormMessage, TextField } from "../ui/Form";
import { SiteLink } from "../ui/SiteLink";
import { FareBreakdown } from "./FareBreakdown";
import { VehiclePicker } from "./VehiclePicker";

interface BookingWizardProps {
  vehicles: Vehicle[];
  person: { name: string; phone: string; email: string };
  cashEnabled: boolean;
  /** Earliest and latest selectable pickup, as date-field values in India time. */
  earliest: string;
  latest: string;
}

type Errors = Record<string, string>;
const [VEHICLE, JOURNEY, PEOPLE, REVIEW] = [0, 1, 2, 3];
const peopleFields = ["passengers", "name", "phone", "email", "requirements", "payment"];

/** Vehicle, journey, passengers, review. Prices and availability always come from the server. */
export function BookingWizard({ vehicles, person, cashEnabled, earliest, latest }: BookingWizardProps) {
  const t = useTranslations("booking");
  const format = useFormatter();
  const router = useRouter();
  const steps = t.raw("steps") as string[];
  const [step, setStep] = useState(VEHICLE);
  const [trip, setTrip] = useState<TripDetails>({
    vehicleId: "", tripType: "one_way", pickup: "", drop: "", start: "", end: "", distance: "",
    passengers: "1", ...person, requirements: "", payment: "pay_later",
  });
  const [fare, setFare] = useState<Fare | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState<string>();
  const [working, startWork] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const moved = useRef(false);
  // The same booking keeps the same id, so pressing twice or retrying never books twice.
  const request = useRef({ id: "", content: "" });
  const vehicle = vehicles.find((item) => item.id === trip.vehicleId);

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
    // Show the step that holds the first problem.
    const fields = Object.keys(result.errors ?? {});
    if (step === REVIEW && fields.length) {
      moved.current = true;
      setStep(fields.every((field) => peopleFields.includes(field)) ? PEOPLE : JOURNEY);
    }
    setErrors(result.errors ?? {});
    setProblem(result.code);
  }

  function submitStep(event: FormEvent) {
    event.preventDefault();
    if (working) return;
    setProblem(undefined);
    setErrors({});
    startWork(async () => {
      try {
        if (step === REVIEW) {
          const content = JSON.stringify(trip);
          if (request.current.content !== content) request.current = { id: crypto.randomUUID(), content };
          const result = await createBooking(request.current.id, trip);
          if (result.ok) router.push(`/dashboard/travels/${result.reference}?new=1`);
          else fail(result);
          return;
        }
        if (step === PEOPLE) {
          const found = checkPeople();
          if (Object.keys(found).length) {
            setErrors(found);
            return;
          }
        }
        const result = await quoteTrip(step === JOURNEY ? { ...trip, passengers: "1" } : trip);
        if (!result.ok) return fail(result);
        setFare(result.fare);
        go(step + 1);
      } catch {
        setProblem("GENERIC");
      }
    });
  }

  /** A quick check for the visitor's convenience; the server repeats it. */
  function checkPeople(): Errors {
    const found: Errors = {};
    if (!/^\d+$/.test(trip.passengers) || Number(trip.passengers) < 1) found.passengers = "passengers";
    if (trip.name.trim().length < 2) found.name = "name";
    if (trip.phone.replace(/\D/g, "").length < 7) found.phone = "phone";
    if (!/^\S+@\S+\.\S+$/.test(trip.email.trim())) found.email = "email";
    return found;
  }

  const dateTime = (value: Date) => format.dateTime(value, { dateStyle: "medium", timeStyle: "short" });
  const isOneWay = trip.tripType === "one_way";

  function reviewRows(): [string, ReactNode][] {
    const start = fromIndiaTime(trip.start);
    const rows: [string, ReactNode][] = [
      [t("review.vehicle"), vehicle?.name],
      [t("journey.type"), t(`tripTypes.${trip.tripType}`)],
      [t("review.route"), t("review.routeValue", { pickup: trip.pickup, drop: trip.drop })],
      [t("review.start"), start && dateTime(start)],
      [t(isOneWay ? "review.endEstimated" : "review.end"), fare?.ends_at && dateTime(new Date(fare.ends_at))],
      [t("review.duration"), fare && !isOneWay && `${t("review.days", { count: fare.days })} (${t("review.hours", { count: fare.hours })})`],
      [t("review.distance"), trip.distance && t("review.km", { count: Number(trip.distance) })],
      [t("review.passengers"), trip.passengers],
      [t("review.contact"), <>{trip.name}<br />{trip.phone}<br />{trip.email}</>],
      [t("review.requirements"), trip.requirements],
      [t("review.payment"), t(`payment.${trip.payment}`)],
    ];
    return rows.filter(([, value]) => Boolean(value));
  }

  const titles = [t("vehicle.title"), t("journey.title"), t("passengers.title"), t("review.title")];

  return (
    <div>
      <ol aria-label={t("stepOf", { current: step + 1, total: steps.length })} className="mb-8 grid grid-cols-4 gap-2 sm:gap-4">
        {steps.map((name, index) => (
          <li key={name} aria-current={index === step ? "step" : undefined} className={index <= step ? "text-white" : "text-muted"}>
            <span className={`block h-1.5 rounded-full transition-colors duration-500 ${index <= step ? "bg-cyan" : "bg-white/15"}`} />
            <span className="mt-2 flex items-center gap-1.5 text-sm sm:text-base">
              {index < step && <Check aria-hidden="true" className="size-4 shrink-0 text-cyan" />}
              <span className="truncate">{name}</span>
            </span>
          </li>
        ))}
      </ol>

      <h2 ref={heading} tabIndex={-1} className="card-title mb-5 text-2xl outline-none sm:text-3xl">{titles[step]}</h2>

      {step === VEHICLE ? (
        <VehiclePicker
          vehicles={vehicles}
          selected={trip.vehicleId}
          onChoose={({ id }) => {
            setTrip((current) => ({ ...current, vehicleId: id }));
            go(JOURNEY);
          }}
        />
      ) : (
        <form ref={form} onSubmit={submitStep} noValidate className="glass rounded-3xl p-5 sm:p-8">
          <div className="relative grid gap-5 sm:grid-cols-2">
            {step === JOURNEY && (
              <>
                <Field label={t("journey.type")} error={errors.tripType}>
                  {(props) => (
                    <select {...props} value={trip.tripType} onChange={(event) => setTrip({ ...trip, tripType: event.target.value as TripType })}>
                      {tripTypes.map((type) => <option key={type} value={type}>{t(`tripTypes.${type}`)}</option>)}
                    </select>
                  )}
                </Field>
                <TextField label={t("journey.distance")} hint={t("journey.distanceHint")} inputMode="numeric" value={trip.distance} onChange={set("distance")} maxLength={5} error={errors.distance} />
                <TextField label={t("journey.pickup")} value={trip.pickup} onChange={set("pickup")} maxLength={200} autoComplete="off" required error={errors.pickup} />
                <TextField label={t("journey.drop")} value={trip.drop} onChange={set("drop")} maxLength={200} autoComplete="off" required error={errors.drop} />
                <TextField label={t("journey.start")} hint={t("journey.timezone")} type="datetime-local" min={earliest} max={latest} value={trip.start} onChange={set("start")} required error={errors.start} />
                {!isOneWay && (
                  <TextField label={t("journey.end")} type="datetime-local" min={trip.start || earliest} value={trip.end} onChange={set("end")} required error={errors.end} />
                )}
              </>
            )}

            {step === PEOPLE && (
              <>
                <TextField label={t("passengers.count")} hint={vehicle && t("passengers.max", { count: vehicle.seats })} type="number" inputMode="numeric" min={1} max={vehicle?.seats} value={trip.passengers} onChange={set("passengers")} required error={errors.passengers} />
                <TextField label={t("passengers.name")} autoComplete="name" value={trip.name} onChange={set("name")} maxLength={80} required error={errors.name} />
                <TextField label={t("passengers.phone")} type="tel" autoComplete="tel" value={trip.phone} onChange={set("phone")} maxLength={24} required error={errors.phone} />
                <TextField label={t("passengers.email")} type="email" autoComplete="email" value={trip.email} onChange={set("email")} maxLength={254} required error={errors.email} />
                <Field label={t("passengers.requirements")} hint={t("passengers.requirementsHint")} error={errors.requirements} className="sm:col-span-2">
                  {(props) => <textarea {...props} rows={3} maxLength={1000} value={trip.requirements} onChange={set("requirements")} />}
                </Field>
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
                    <FareBreakdown fare={fare} />
                  </div>
                  {cashEnabled && (
                    <fieldset className="mt-5">
                      <legend className="mb-2 font-medium">{t("review.payment")}</legend>
                      <div className="flex flex-wrap gap-3">
                        {(["pay_later", "cash"] as const).map((method) => (
                          <label key={method} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border border-line px-4 has-checked:border-cyan">
                            <input type="radio" name="payment" checked={trip.payment === method} onChange={() => setTrip({ ...trip, payment: method })} className="size-4 accent-violet" />
                            {t(`payment.${method}`)}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}
                  <p className="mt-5 text-muted">{t("review.note")}</p>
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
