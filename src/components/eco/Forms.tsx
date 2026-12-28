"use client";

import { CircleAlert, CircleCheck, LoaderCircle, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useId, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { sendBulkEnquiry, subscribeNewsletter } from "@/actions/eco";
import type { FormState } from "@/lib/form";

export function Notice({ code, success }: { code?: string; success?: ReactNode }) {
  const t = useTranslations("errors");
  return (
    <div role={code ? "alert" : "status"} className="empty:hidden">
      {code ? (
        <p className="flex items-start gap-2 rounded-2xl border border-[rgb(180_65_47/0.3)] bg-[rgb(180_65_47/0.07)] px-4 py-3 text-[var(--eco-red)]">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" /> {t(t.has(code) ? code : "GENERIC")}
        </p>
      ) : success ? (
        <p className="flex items-start gap-2 rounded-2xl border border-[rgb(31_61_43/0.2)] bg-[var(--eco-sage-soft)] px-4 py-3 text-[var(--eco-forest)]">
          <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" /> {success}
        </p>
      ) : null}
    </div>
  );
}

export function Submit({ children, className = "" }: { children: ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`eco-btn eco-btn-primary ${className}`}>
      {pending && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />} {children}
    </button>
  );
}

interface EcoFieldProps {
  label: string;
  name: string;
  state: FormState;
  hint?: string;
  wide?: boolean;
  as?: "input" | "textarea" | "select";
  options?: { value: string; label: string }[];
}

/** One labelled control. Problems from the server appear under it and are announced. */
export function EcoField({ label, name, state, hint, wide, as = "input", options = [], ...rest }: EcoFieldProps & Omit<ComponentProps<"input">, "name">) {
  const t = useTranslations("errors");
  const id = useId();
  const error = state.errors?.[name];
  const control = {
    id, name, className: "eco-field",
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": [error && `${id}-e`, hint && `${id}-h`].filter(Boolean).join(" ") || undefined,
    defaultValue: state.ok ? undefined : (state.values?.[name] ?? (rest.defaultValue as string | undefined)),
  };
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <label htmlFor={id} className="mb-1.5 block text-[0.95rem] font-medium">{label}</label>
      {as === "textarea" ? (
        <textarea {...control} rows={4} maxLength={rest.maxLength} placeholder={rest.placeholder} required={rest.required} />
      ) : as === "select" ? (
        <select {...control} key={String(control.defaultValue)}>
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      ) : (
        <input {...rest} {...control} />
      )}
      {hint && <p id={`${id}-h`} className="mt-1 text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-e`} className="mt-1 text-[0.93rem] text-[var(--eco-red)]">{t(t.has(error) ? error : "GENERIC")}</p>}
    </div>
  );
}

/** Hidden from people; bots fill it in and are turned away. */
const Trap = () => (
  <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
    <label>Website <input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
  </div>
);

export function NewsletterForm({ dark = false }: { dark?: boolean }) {
  const t = useTranslations("eco.newsletter");
  const [state, action] = useActionState<FormState, FormData>(subscribeNewsletter, {});
  const id = useId();
  return (
    <form action={action} noValidate className="relative grid gap-3">
      <Trap />
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <label htmlFor={id} className="sr-only">{t("email")}</label>
        <input
          id={id}
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder={t("placeholder")}
          defaultValue={state.ok ? "" : state.values?.email}
          aria-invalid={state.errors?.email ? true : undefined}
          className={`eco-field !rounded-full ${dark ? "!border-white/25 !bg-white/10 !text-white placeholder:!text-white/60" : ""}`}
        />
        <Submit className={dark ? "!bg-[var(--eco-beige)] !text-[var(--eco-forest)] hover:!bg-white" : ""}>{t("subscribe")}</Submit>
      </div>
      {state.ok ? (
        <p role="status" className={dark ? "text-[var(--eco-beige)]" : "text-[var(--eco-forest)]"}>{t("thanks")}</p>
      ) : (
        <Notice code={state.code === "CHECK_FIELDS" ? "email" : state.code} />
      )}
      <p className={`text-sm ${dark ? "text-white/60" : "text-muted"}`}>{t("privacy")}</p>
    </form>
  );
}

/** Wholesale quote request. A signed-in customer's name, email and phone are filled in. */
export function BulkEnquiryForm({ person }: { person?: { name: string; email: string; phone: string } }) {
  const t = useTranslations("eco.bulk");
  const [state, action] = useActionState<FormState, FormData>(sendBulkEnquiry, {});
  if (state.ok) {
    return (
      <div className="eco-card grid gap-3 p-8 text-center">
        <CircleCheck aria-hidden="true" className="mx-auto size-10 text-[var(--eco-forest)]" />
        <h3 className="eco-display text-2xl text-[var(--eco-forest)]">{t("sentTitle")}</h3>
        <p className="text-muted">{t("sentText")}</p>
      </div>
    );
  }
  const types = ["hotel", "restaurant", "catering", "events", "retail", "wholesale", "other"];
  return (
    <form action={action} noValidate className="eco-card relative grid gap-4 p-5 sm:grid-cols-2 sm:p-8">
      <Trap />
      <EcoField label={t("name")} name="name" state={state} autoComplete="name" defaultValue={person?.name} required />
      <EcoField label={t("company")} name="company" state={state} autoComplete="organization" />
      <EcoField label={t("email")} name="email" state={state} type="email" autoComplete="email" defaultValue={person?.email} required />
      <EcoField label={t("phone")} name="phone" state={state} type="tel" autoComplete="tel" defaultValue={person?.phone} required />
      <EcoField label={t("businessType")} name="business_type" state={state} as="select"
        options={[{ value: "", label: t("choose") }, ...types.map((value) => ({ value: t(`types.${value}`), label: t(`types.${value}`) }))]} />
      <EcoField label={t("quantity")} name="quantity" state={state} placeholder={t("quantityHint")} required />
      <EcoField label={t("products")} name="products" state={state} wide placeholder={t("productsHint")} required />
      <EcoField label={t("location")} name="location" state={state} placeholder={t("locationHint")} required />
      <EcoField label={t("neededBy")} name="needed_by" state={state} type="date" />
      <EcoField label={t("budget")} name="budget" state={state} wide placeholder={t("budgetHint")} />
      <EcoField label={t("message")} name="message" state={state} as="textarea" wide maxLength={1500} />
      <div className="grid justify-items-start gap-3 sm:col-span-2">
        <Notice code={state.code} />
        <Submit><Send aria-hidden="true" className="size-4" /> {t("send")}</Submit>
        <p className="text-sm text-muted">{t("note")}</p>
      </div>
    </form>
  );
}
