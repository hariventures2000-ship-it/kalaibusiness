"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { company, enquiryEndpoint } from "@/lib/mnm/content";
import { Icon } from "./Icon";

type Values = { name: string; mobile: string; email: string; description: string; captcha: string };
type Status = "idle" | "sending" | "sent" | "failed";

const EMPTY: Values = { name: "", mobile: "", email: "", description: "", captcha: "" };
const FIELDS = [
  { key: "name", label: "Your Name", type: "text", autoComplete: "name" },
  { key: "mobile", label: "Your Mobile No", type: "tel", autoComplete: "tel" },
  { key: "email", label: "Your Email", type: "email", autoComplete: "email" },
  { key: "description", label: "Description", type: "textarea", autoComplete: "off" },
  { key: "captcha", label: "Captcha Code", type: "text", autoComplete: "off" },
] as const;

/** A light check against simple bots. The code lives in the browser, so the server must run its own check as well. */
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

export function validateEnquiry(values: Values, code: string): Partial<Values> {
  const errors: Partial<Values> = {};
  if (!values.name.trim()) errors.name = "Enter your name";
  if (!/^(\+?91|0)?[6-9]\d{9}$/.test(values.mobile.replace(/[\s-]/g, "")))
    errors.mobile = "Enter a 10-digit mobile number";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(values.email.trim()))
    errors.email = "Enter an email address, such as name@example.com";
  if (values.description.trim().length < 10) errors.description = "Describe the project in a sentence or two";
  if (values.captcha.trim() !== code) errors.captcha = "Type the four numbers shown";
  return errors;
}

export function EnquiryForm() {
  const [values, setValues] = useState(EMPTY);
  const [tried, setTried] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const code = useSyncExternalStore(captcha.subscribe, captcha.read, () => "");
  const form = useRef<HTMLFormElement>(null);
  const errors = tried ? validateEnquiry(values, code) : {};

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (status === "sending") return;
    setTried(true);
    const problems = validateEnquiry(values, code);
    const first = FIELDS.find((field) => problems[field.key]);
    if (first) {
      form.current?.querySelector<HTMLElement>(`#enquiry-${first.key}`)?.focus();
      return;
    }
    setStatus("sending");
    const { captcha: _checked, ...enquiry } = values;
    void _checked;
    try {
      const response = await fetch(enquiryEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name.trim(),
          email: values.email.trim(),
          phone: values.mobile.trim(),
          business: "kalai-construction",
          subject: "Construction Enquiry",
          message: values.description.trim(),
        }),
      });
      if (!response.ok) throw new Error(`Enquiry failed with ${response.status}`);
      setStatus("sent");
      setValues(EMPTY);
      setTried(false);
      captcha.renew();
    } catch {
      setStatus("failed");
    }
  }

  return (
    <form ref={form} className="mnm-form" noValidate onSubmit={submit}>
      {FIELDS.map(({ key, label, type, autoComplete }) => {
        const shared = {
          id: `enquiry-${key}`,
          name: key,
          value: values[key],
          autoComplete,
          "aria-invalid": Boolean(errors[key]),
          "aria-describedby": errors[key] ? `enquiry-${key}-error` : undefined,
          onChange: (event: { target: { value: string } }) => {
            setValues((previous) => ({ ...previous, [key]: event.target.value }));
            if (status !== "sending") setStatus("idle");
          },
        };
        return (
          <div key={key} className={`mnm-form-${key}`}>
            <div className="mnm-field">
              {type === "textarea" ? (
                <textarea rows={5} placeholder=" " {...shared} />
              ) : (
                <input type={type} placeholder=" " {...shared} />
              )}
              <label htmlFor={shared.id}>{label}</label>
              {key === "captcha" && (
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
              )}
            </div>
            {errors[key] && (
              <p id={`enquiry-${key}-error`} className="mnm-form-error">
                {errors[key]}
              </p>
            )}
          </div>
        );
      })}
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
      <div role="status">
        {status === "sent" && <p className="mnm-form-note">We have received your enquiry.</p>}
        {status === "failed" && (
          <p className="mnm-form-note mnm-form-note--failed">
            Your enquiry was not sent. Try again, call <a href={company.phoneHref}>{company.phone}</a>, or{" "}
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
