"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { CircleAlert, CircleCheck, LoaderCircle, Send } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  enquiryFields, enquiryTopics, fieldLimits, normaliseEnquiry, validateEnquiry,
  type Enquiry, type EnquiryErrors, type EnquiryField, type EnquiryTopic,
} from "@/lib/enquiry";
import { buttonClass } from "./ui/Button";

const TIMEOUT_MS = 30_000;
const GENERIC_ERROR = "Your message could not be sent. Check your connection and try again.";

type Status = { state: "idle" } | { state: "sending" } | { state: "sent" } | { state: "failed"; message: string };

function createSubmissionId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function ContactForm({ defaultTopic = "" }: { defaultTopic?: EnquiryTopic | "" }) {
  const empty: Enquiry = { name: "", email: "", phone: "", business: defaultTopic, subject: "", message: "" };
  const formId = useId();
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<EnquiryErrors>({});
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const formRef = useRef<HTMLFormElement>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);
  // Retrying the same enquiry reuses its id, so the server cannot deliver it twice.
  const submission = useRef({ id: "", content: "" });
  const sending = status.state === "sending";

  useEffect(() => {
    if (status.state === "sent") sentRef.current?.focus();
  }, [status.state]);

  function update(field: EnquiryField, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    if (errors[field]) setErrors((previous) => ({ ...previous, [field]: undefined }));
  }

  function checkField(field: EnquiryField) {
    // Leaving an untouched field is not a mistake; only check what has been filled in.
    if (!values[field]) return;
    const message = validateEnquiry(normaliseEnquiry(values))[field];
    setErrors((previous) => ({ ...previous, [field]: message }));
  }

  function showErrors(found: EnquiryErrors) {
    setErrors(found);
    const first = enquiryFields.find((field) => found[field]);
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;

    const enquiry = normaliseEnquiry(values);
    const found = validateEnquiry(enquiry);
    if (Object.keys(found).length > 0) {
      setStatus({ state: "idle" });
      showErrors(found);
      return;
    }

    inFlight.current = true;
    const content = JSON.stringify(enquiry);
    if (submission.current.content !== content) submission.current = { id: createSubmissionId(), content };
    setErrors({});
    setStatus({ state: "sending" });
    const website = new FormData(event.currentTarget).get("website");

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...enquiry, website, submissionId: submission.current.id }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const result = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string; errors?: EnquiryErrors }
        | null;

      if (response.ok && result?.ok === true) {
        setValues(empty);
        submission.current = { id: "", content: "" };
        setStatus({ state: "sent" });
      } else {
        setStatus({ state: "failed", message: result?.message ?? GENERIC_ERROR });
        if (result?.errors) showErrors(result.errors);
      }
    } catch {
      setStatus({ state: "failed", message: GENERIC_ERROR });
    } finally {
      inFlight.current = false;
    }
  }

  if (status.state === "sent") {
    return (
      <m.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="glass grid min-h-[28rem] place-content-center justify-items-center rounded-3xl p-8 text-center"
      >
        <CircleCheck aria-hidden="true" strokeWidth={1.4} className="size-16 text-[#7be8a4]" />
        <h3 ref={sentRef} tabIndex={-1} className="card-title mt-5 text-2xl outline-none">
          Enquiry sent
        </h3>
        <p className="mt-2 max-w-[36ch] text-muted">
          Thank you. Your message has reached our team and we will reply using the details you gave.
        </p>
        <button type="button" onClick={() => setStatus({ state: "idle" })} className={buttonClass("glass", "mt-7")}>
          Send another enquiry
        </button>
      </m.div>
    );
  }

  const fieldProps = (field: EnquiryField) => ({
    id: `${formId}-${field}`,
    name: field,
    value: values[field],
    required: true,
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": errors[field] ? `${formId}-${field}-error` : undefined,
    onChange: (event: { target: { value: string } }) => update(field, event.target.value),
    onBlur: () => checkField(field),
    className: "field",
  });

  const row = (field: EnquiryField, label: string, control: ReactNode, wide = false) => (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <label htmlFor={`${formId}-${field}`} className="mb-1.5 block font-medium">
        {label}
      </label>
      {control}
      {errors[field] && (
        <p id={`${formId}-${field}-error`} className="mt-1.5 text-base text-[var(--danger)]">
          {errors[field]}
        </p>
      )}
    </div>
  );

  return (
    <form
      ref={formRef}
      // method and action keep details out of the address bar if scripts fail to load.
      method="post"
      action="/api/contact"
      onSubmit={handleSubmit}
      noValidate
      aria-busy={sending}
      className="glass rounded-3xl p-5 sm:p-8"
    >
      <div className="relative grid gap-5 sm:grid-cols-2">
        {row("name", "Full Name", <input type="text" autoComplete="name" maxLength={fieldLimits.name} {...fieldProps("name")} />)}
        {row("email", "Email Address", <input type="email" inputMode="email" autoComplete="email" maxLength={fieldLimits.email} {...fieldProps("email")} />)}
        {row("phone", "Phone Number", <input type="tel" inputMode="tel" autoComplete="tel" maxLength={fieldLimits.phone} {...fieldProps("phone")} />)}
        {row(
          "business",
          "Select Business",
          <select {...fieldProps("business")}>
            <option value="" disabled>
              Choose one
            </option>
            {enquiryTopics.map((topic) => (
              <option key={topic.value} value={topic.value}>
                {topic.label}
              </option>
            ))}
          </select>,
        )}
        {row("subject", "Subject", <input type="text" autoComplete="off" maxLength={fieldLimits.subject} {...fieldProps("subject")} />, true)}
        {row("message", "Message", <textarea rows={5} maxLength={fieldLimits.message} {...fieldProps("message")} />, true)}

        {/* Trap for automated form fillers; hidden from people and assistive technology. */}
        <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
          <label>
            Leave this empty
            <input type="text" name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>

        <div className="sm:col-span-2">
          <div role="alert">
            <AnimatePresence>
              {status.state === "failed" && (
                <m.p
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mb-4 flex items-start gap-3 rounded-xl border border-[var(--danger)]/50 bg-[#ff6b7a]/10 p-4 text-[var(--danger)]"
                >
                  <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
                  {status.message}
                </m.p>
              )}
            </AnimatePresence>
          </div>
          <button type="submit" disabled={sending} className={buttonClass("primary", "w-full disabled:opacity-75 sm:w-auto")}>
            {sending ? (
              <>
                <LoaderCircle aria-hidden="true" className="size-5 animate-spin" /> Sending…
              </>
            ) : (
              <>
                <Send aria-hidden="true" className="size-4" /> Send Enquiry
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
