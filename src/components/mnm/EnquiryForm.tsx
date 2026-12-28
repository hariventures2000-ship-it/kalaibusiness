"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  BEDROOM_OPTIONS,
  BUDGET_OPTIONS,
  CALL_TIME_OPTIONS,
  DESCRIPTION_LIMIT,
  EMPTY_CONSTRUCTION_ENQUIRY,
  FLOOR_OPTIONS,
  LAND_OPTIONS,
  PLAN_OPTIONS,
  PLOT_UNITS,
  PROJECT_TYPES,
  REACH_OPTIONS,
  START_OPTIONS,
  WORK_NEEDED,
  type ConstructionEnquiryErrors,
  type ConstructionEnquiryValues,
  validateStep1,
  validateStep2,
  validateStep3,
  buildConstructionSubject,
  formatConstructionMessage,
} from "@/lib/mnm/construction-enquiry";
import { company, enquiryEndpoint } from "@/lib/mnm/content";
import type { ConstructionPerson } from "@/lib/mnm/person";
import { Icon } from "./Icon";

type Status = "idle" | "sending" | "sent" | "failed";
type Step = 1 | 2 | 3;

const STEP_TITLES: Record<Step, string> = {
  1: "Your project",
  2: "Your site",
  3: "Your details",
};

const captcha = {
  code: "",
  listeners: new Set<() => void>(),
  renew() {
    captcha.code = String(Math.floor(1000 + Math.random() * 9000));
    captcha.listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    captcha.listeners.add(listener);
    return () => captcha.listeners.delete(listener);
  },
  read() {
    if (!captcha.code) captcha.code = String(Math.floor(1000 + Math.random() * 9000));
    return captcha.code;
  },
};

function OptionGroup({
  id,
  legend,
  options,
  value,
  optional,
  error,
  onChange,
  compact,
}: {
  id: string;
  legend: string;
  options: readonly string[];
  value: string;
  optional?: boolean;
  error?: string;
  onChange: (next: string) => void;
  compact?: boolean;
}) {
  return (
    <fieldset className="mnm-group" id={id} aria-describedby={error ? `${id}-error` : undefined}>
      <legend>
        {legend}
        {optional && <span className="mnm-opt">optional</span>}
      </legend>
      <div className={`mnm-choices${compact ? " mnm-choices--compact" : ""}`} role="radiogroup" aria-label={legend}>
        {options.map((opt) => {
          const selected = value === opt;
          return (
            <button
              key={opt}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`mnm-choice${selected ? " is-selected" : ""}`}
              onClick={() => onChange(optional && selected ? "" : opt)}
            >
              {opt}
            </button>
          );
        })}
      </div>
      {error && (
        <p id={`${id}-error`} className="mnm-form-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function EnquiryForm({ person }: { person: ConstructionPerson | null }) {
  // Someone signed in starts with their own name, mobile and email filled in. They can still change them.
  const blank: ConstructionEnquiryValues = person
    ? { ...EMPTY_CONSTRUCTION_ENQUIRY, name: person.name, email: person.email, mobile: person.phone }
    : EMPTY_CONSTRUCTION_ENQUIRY;
  const [step, setStep] = useState<Step>(1);
  const [values, setValues] = useState<ConstructionEnquiryValues>(blank);
  const [captchaInput, setCaptchaInput] = useState("");
  const [triedStep, setTriedStep] = useState<Record<Step, boolean>>({ 1: false, 2: false, 3: false });
  const [status, setStatus] = useState<Status>("idle");
  const [draft, setDraft] = useState<{ whatsapp: string; mail: string } | null>(null);
  const code = useSyncExternalStore(captcha.subscribe, captcha.read, () => "");
  const form = useRef<HTMLFormElement>(null);

  const setField = <K extends keyof ConstructionEnquiryValues>(key: K, next: ConstructionEnquiryValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: next }));
    if (status !== "sending") setStatus("idle");
  };

  function getStepErrors(targetStep: Step): ConstructionEnquiryErrors {
    if (targetStep === 1) return validateStep1(values);
    if (targetStep === 2) return validateStep2(values);
    const e = validateStep3(values);
    if (captchaInput.trim() !== code) e.captcha = "Type the four numbers shown";
    return e;
  }

  const errors = triedStep[step] ? getStepErrors(step) : {};

  function focusFirstError(err: ConstructionEnquiryErrors) {
    const firstKey = Object.keys(err)[0];
    if (!firstKey) return;
    const el = form.current?.querySelector<HTMLElement>(`#enquiry-${firstKey}, #enquiry-${firstKey} button`);
    el?.focus();
  }

  function handleNext() {
    setTriedStep((prev) => ({ ...prev, [step]: true }));
    const err = getStepErrors(step);
    if (Object.keys(err).length > 0) {
      focusFirstError(err);
      return;
    }
    setStep((s) => (s < 3 ? ((s + 1) as Step) : s));
  }

  function handleBack() {
    setStep((s) => (s > 1 ? ((s - 1) as Step) : s));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (step < 3) {
      handleNext();
      return;
    }
    if (status === "sending") return;
    setTriedStep((prev) => ({ ...prev, 3: true }));
    const err = getStepErrors(3);
    if (Object.keys(err).length > 0) {
      focusFirstError(err);
      return;
    }

    setStatus("sending");
    try {
      const response = await fetch(enquiryEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!response.ok) throw new Error(`Enquiry failed with ${response.status}`);
      // The request is saved for the owner portal. Now open WhatsApp with the quotation written out,
      // so the customer reads it and presses send. Email is there for anyone who prefers it.
      const subject = buildConstructionSubject(values);
      const text = [`Hello Kalai Construction, I would like a quotation.`, "", `Name: ${values.name}`, `Mobile: ${values.mobile}`, `Email: ${values.email}`, "", formatConstructionMessage(values)].join("\n");
      const whatsapp = `https://wa.me/${company.whatsappNumber}?text=${encodeURIComponent(text)}`;
      const mail = `mailto:${company.quotationEmail}?subject=${encodeURIComponent(`Quotation request: ${subject}`)}&body=${encodeURIComponent(text)}`;
      setDraft({ whatsapp, mail });
      window.open(whatsapp, "_blank", "noopener");
      setStatus("sent");
      setValues(blank);
      setCaptchaInput("");
      setTriedStep({ 1: false, 2: false, 3: false });
      setStep(1);
      captcha.renew();
    } catch {
      setStatus("failed");
    }
  }

  const showUse =
    values.projectType === "Shop or showroom" ||
    values.projectType === "Factory or warehouse" ||
    values.projectType === "School, hospital or institution";

  return (
    <form ref={form} className="mnm-form" noValidate onSubmit={submit}>
      <div className="mnm-steps" aria-label={`Step ${step} of 3: ${STEP_TITLES[step]}`}>
        <div className="mnm-steps-head">
          <span>
            Step {step} of 3 — <strong>{STEP_TITLES[step]}</strong>
          </span>
          <span>{Math.round((step / 3) * 100)}%</span>
        </div>
        <div className="mnm-steps-track" aria-hidden="true">
          <i style={{ width: `${(step / 3) * 100}%` }} />
        </div>
      </div>

      {step === 1 && (
        <>
          <OptionGroup
            id="enquiry-projectType"
            legend="Project type"
            options={PROJECT_TYPES}
            value={values.projectType}
            error={errors.projectType}
            onChange={(next) => setField("projectType", next)}
          />
          <OptionGroup
            id="enquiry-workNeeded"
            legend="Work needed"
            options={WORK_NEEDED}
            value={values.workNeeded}
            error={errors.workNeeded}
            onChange={(next) => setField("workNeeded", next)}
          />
          {values.projectType === "House or villa" && (
            <OptionGroup
              id="enquiry-bedrooms"
              legend="Number of bedrooms"
              options={BEDROOM_OPTIONS}
              value={values.bedrooms}
              optional
              compact
              onChange={(next) => setField("bedrooms", next)}
            />
          )}
          {values.projectType === "Office or workplace" && (
            <div className="mnm-form-field">
              <div className="mnm-field">
                <input
                  id="enquiry-peopleCount"
                  type="text"
                  inputMode="numeric"
                  placeholder=" "
                  value={values.peopleCount}
                  onChange={(e) => setField("peopleCount", e.target.value)}
                />
                <label htmlFor="enquiry-peopleCount">Approximate number of people (optional)</label>
              </div>
            </div>
          )}
          {showUse && (
            <div className="mnm-form-field">
              <div className="mnm-field">
                <input
                  id="enquiry-buildingUse"
                  type="text"
                  placeholder=" "
                  maxLength={160}
                  value={values.buildingUse}
                  onChange={(e) => setField("buildingUse", e.target.value)}
                />
                <label htmlFor="enquiry-buildingUse">What will the building be used for? (optional)</label>
              </div>
            </div>
          )}
          {values.projectType === "Other" && (
            <div className="mnm-form-field">
              <div className="mnm-field">
                <input
                  id="enquiry-otherBuild"
                  type="text"
                  placeholder=" "
                  maxLength={160}
                  value={values.otherBuild}
                  onChange={(e) => setField("otherBuild", e.target.value)}
                />
                <label htmlFor="enquiry-otherBuild">Tell us what you want to build (optional)</label>
              </div>
            </div>
          )}
        </>
      )}

      {step === 2 && (
        <>
          <div className="mnm-form-field">
            <div className="mnm-field">
              <input
                id="enquiry-siteLocation"
                type="text"
                placeholder=" "
                maxLength={120}
                value={values.siteLocation}
                aria-invalid={Boolean(errors.siteLocation)}
                aria-describedby={errors.siteLocation ? "enquiry-siteLocation-error" : undefined}
                onChange={(e) => setField("siteLocation", e.target.value)}
              />
              <label htmlFor="enquiry-siteLocation">Site location (town or area)</label>
            </div>
            {errors.siteLocation && (
              <p id="enquiry-siteLocation-error" className="mnm-form-error">
                {errors.siteLocation}
              </p>
            )}
          </div>

          <OptionGroup
            id="enquiry-hasLand"
            legend="Do you have the land?"
            options={LAND_OPTIONS}
            value={values.hasLand}
            optional
            compact
            onChange={(next) => setField("hasLand", next)}
          />

          <div className="mnm-plot-row">
            <div className="mnm-field">
              <input
                id="enquiry-plotSize"
                type="text"
                inputMode="decimal"
                placeholder=" "
                maxLength={40}
                value={values.plotSize}
                onChange={(e) => setField("plotSize", e.target.value)}
              />
              <label htmlFor="enquiry-plotSize">Plot size (optional)</label>
            </div>
            <div className="mnm-unit-group" role="radiogroup" aria-label="Plot size unit">
              {PLOT_UNITS.map((unit) => (
                <button
                  key={unit}
                  type="button"
                  role="radio"
                  aria-checked={values.plotUnit === unit}
                  className={`mnm-choice${values.plotUnit === unit ? " is-selected" : ""}`}
                  onClick={() => setField("plotUnit", unit)}
                >
                  {unit}
                </button>
              ))}
            </div>
          </div>

          <div className="mnm-form-field">
            <div className="mnm-field">
              <input
                id="enquiry-builtUpArea"
                type="text"
                inputMode="decimal"
                placeholder=" "
                maxLength={40}
                value={values.builtUpArea}
                onChange={(e) => setField("builtUpArea", e.target.value)}
              />
              <label htmlFor="enquiry-builtUpArea">Approximate built-up area in sq ft (optional)</label>
            </div>
          </div>

          <OptionGroup
            id="enquiry-floors"
            legend="Number of floors"
            options={FLOOR_OPTIONS}
            value={values.floors}
            optional
            compact
            onChange={(next) => setField("floors", next)}
          />
          <OptionGroup
            id="enquiry-planStatus"
            legend="Building plan or approval"
            options={PLAN_OPTIONS}
            value={values.planStatus}
            optional
            compact
            onChange={(next) => setField("planStatus", next)}
          />
          <OptionGroup
            id="enquiry-startTime"
            legend="When do you want to start?"
            options={START_OPTIONS}
            value={values.startTime}
            optional
            compact
            onChange={(next) => setField("startTime", next)}
          />
          <OptionGroup
            id="enquiry-budget"
            legend="Budget"
            options={BUDGET_OPTIONS}
            value={values.budget}
            optional
            compact
            onChange={(next) => setField("budget", next)}
          />
        </>
      )}

      {step === 3 && (
        <>
          <div className="mnm-form-name">
            <div className="mnm-field">
              <input
                id="enquiry-name"
                type="text"
                autoComplete="name"
                placeholder=" "
                maxLength={80}
                value={values.name}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "enquiry-name-error" : undefined}
                onChange={(e) => setField("name", e.target.value)}
              />
              <label htmlFor="enquiry-name">Your Name</label>
            </div>
            {errors.name && (
              <p id="enquiry-name-error" className="mnm-form-error">
                {errors.name}
              </p>
            )}
          </div>

          <div className="mnm-form-mobile">
            <div className="mnm-field">
              <input
                id="enquiry-mobile"
                type="tel"
                autoComplete="tel"
                placeholder=" "
                maxLength={24}
                value={values.mobile}
                aria-invalid={Boolean(errors.mobile)}
                aria-describedby={errors.mobile ? "enquiry-mobile-error" : undefined}
                onChange={(e) => setField("mobile", e.target.value)}
              />
              <label htmlFor="enquiry-mobile">Your Mobile No</label>
            </div>
            {errors.mobile && (
              <p id="enquiry-mobile-error" className="mnm-form-error">
                {errors.mobile}
              </p>
            )}
          </div>

          <div className="mnm-form-email">
            <div className="mnm-field">
              <input
                id="enquiry-email"
                type="email"
                autoComplete="email"
                placeholder=" "
                maxLength={254}
                value={values.email}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "enquiry-email-error" : undefined}
                onChange={(e) => setField("email", e.target.value)}
              />
              <label htmlFor="enquiry-email">Your Email</label>
            </div>
            {errors.email && (
              <p id="enquiry-email-error" className="mnm-form-error">
                {errors.email}
              </p>
            )}
          </div>

          <OptionGroup
            id="enquiry-reachBy"
            legend="Best way to reach you"
            options={REACH_OPTIONS}
            value={values.reachBy}
            optional
            compact
            onChange={(next) => setField("reachBy", next)}
          />
          <OptionGroup
            id="enquiry-bestTime"
            legend="Best time to call"
            options={CALL_TIME_OPTIONS}
            value={values.bestTime}
            optional
            compact
            onChange={(next) => setField("bestTime", next)}
          />

          <label className="mnm-check" htmlFor="enquiry-freeSiteVisit">
            <input
              id="enquiry-freeSiteVisit"
              type="checkbox"
              checked={values.freeSiteVisit}
              onChange={(e) => setField("freeSiteVisit", e.target.checked)}
            />
            <span>I would like a free site visit (optional)</span>
          </label>

          <div className="mnm-form-description">
            <div className="mnm-field">
              <textarea
                id="enquiry-description"
                rows={4}
                placeholder=" "
                maxLength={DESCRIPTION_LIMIT}
                value={values.description}
                aria-invalid={Boolean(errors.description)}
                aria-describedby={errors.description ? "enquiry-description-error" : "enquiry-description-count"}
                onChange={(e) => setField("description", e.target.value)}
              />
              <label htmlFor="enquiry-description">Description (optional)</label>
            </div>
            <p id="enquiry-description-count" className="mnm-char-count">
              {values.description.length} / {DESCRIPTION_LIMIT} characters
            </p>
            {errors.description && (
              <p id="enquiry-description-error" className="mnm-form-error">
                {errors.description}
              </p>
            )}
          </div>

          <div className="mnm-form-captcha">
            <div className="mnm-field">
              <input
                id="enquiry-captcha"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder=" "
                value={captchaInput}
                aria-invalid={Boolean(errors.captcha)}
                aria-describedby={errors.captcha ? "enquiry-captcha-error" : undefined}
                onChange={(e) => {
                  setCaptchaInput(e.target.value);
                  if (status !== "sending") setStatus("idle");
                }}
              />
              <label htmlFor="enquiry-captcha">Captcha Code</label>
              <div className="mnm-captcha">
                <span role="img" aria-label={`Code ${code.split("").join(" ")}`}>
                  {code.split("").map((digit, index) => (
                    <b key={index}>{digit}</b>
                  ))}
                </span>
                <button type="button" aria-label="Show a new code" onClick={captcha.renew}>
                  <Icon name="refresh" />
                </button>
              </div>
            </div>
            {errors.captcha && (
              <p id="enquiry-captcha-error" className="mnm-form-error">
                {errors.captcha}
              </p>
            )}
          </div>
        </>
      )}

      <div className="mnm-nav-row">
        {step > 1 && (
          <button type="button" className="mnm-step-back" onClick={handleBack}>
            Back
          </button>
        )}
        {step < 3 ? (
          <button type="button" className="mnm-step-next" onClick={handleNext}>
            Next
          </button>
        ) : (
          <button type="submit" className="mnm-send" data-status={status} aria-disabled={status === "sending"}>
            <span className="mnm-send-label">
              {{ idle: "Send", sending: "Sending enquiry", sent: "Enquiry received", failed: "Send again" }[status]}
            </span>
            <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path className="s-plane" d="M4 13.5L24 5l-7.500 19-3.800-7.700z" />
              <circle className="s-spin" cx="14" cy="14" r="9.500" pathLength={1} />
              <path className="s-tick" d="M6 14.500l5.500 5.500L22.500 8.500" pathLength={1} />
            </svg>
          </button>
        )}
      </div>

      <div role="status">
        {status === "sent" && (
          <p className="mnm-form-note">
            Thank you — we have received your quotation request.
            {draft && (
              <>
                {" "}WhatsApp has opened with your quotation written out: check it and press send.{" "}
                <a href={draft.whatsapp} target="_blank" rel="noopener noreferrer">
                  Open WhatsApp again
                </a>
                {" "}or{" "}
                <a href={draft.mail}>send it by email to {company.quotationEmail}</a>.
              </>
            )}
          </p>
        )}
        {status === "failed" && (
          <p className="mnm-form-note mnm-form-note--failed">
            Your enquiry could not be sent right now. Your answers are saved above — please try again, call{" "}
            <a href={company.phoneHref}>{company.phone}</a>, or{" "}
            <a href={company.whatsappHref} target="_blank" rel="noopener noreferrer">
              chat on WhatsApp
            </a>
            .
          </p>
        )}
      </div>
    </form>
  );
}
