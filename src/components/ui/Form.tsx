"use client";

import { CircleAlert, CircleCheck, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/form";
import { buttonClass } from "./Button";

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  /** Key in the "errors" dictionary. */
  error?: string;
  className?: string;
}

interface ControlProps {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
  className: string;
}

/** Label, hint, and error around one control, which receives the matching ids. */
export function Field({ label, hint, error, className, children }: FieldProps & { children: (props: ControlProps) => ReactNode }) {
  const t = useTranslations("errors");
  const id = useId();
  const described = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ");
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-medium">{label}</label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": described || undefined, className: "field" })}
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-[0.95rem] text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1.5 text-base text-[var(--danger)]">{t(t.has(error) ? error : "GENERIC")}</p>}
    </div>
  );
}

export function TextField({ label, hint, error, className, ...input }: FieldProps & ComponentProps<"input">) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(props) => <input {...input} {...props} />}
    </Field>
  );
}

export function PasswordField({ label, hint, error, className, ...input }: FieldProps & ComponentProps<"input">) {
  const t = useTranslations("auth");
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(props) => (
        <div className="relative">
          <input {...input} {...props} type={visible ? "text" : "password"} className="field !pr-13" />
          <button
            type="button"
            onClick={() => setVisible((value) => !value)}
            aria-label={visible ? t("hide") : t("show")}
            className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-xl text-muted hover:text-fg"
          >
            <Icon aria-hidden="true" className="size-5" />
          </button>
        </div>
      )}
    </Field>
  );
}

/** The outcome of the whole form, announced to screen readers. */
export function FormMessage({ code, success }: { code?: string; success?: ReactNode }) {
  const t = useTranslations("errors");
  return (
    <div role={code ? "alert" : "status"} className="empty:hidden">
      {code && (
        <p className="flex items-start gap-3 rounded-xl border border-[var(--danger)]/50 bg-[#ff6b7a]/10 p-4 text-[var(--danger)]">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          {t(t.has(code) ? code : "GENERIC")}
        </p>
      )}
      {!code && success && (
        <p className="flex items-start gap-3 rounded-xl border border-[#7be8a4]/45 bg-[#7be8a4]/10 p-4 text-[#b8f5cf]">
          <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          {success}
        </p>
      )}
    </div>
  );
}

interface SubmitButtonProps extends ComponentProps<"button"> {
  working: string;
  variant?: "primary" | "glass";
}

export function SubmitButton({ children, working, variant, className = "", ...button }: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" {...button} disabled={pending || button.disabled} className={buttonClass(variant, `disabled:opacity-70 ${className}`)}>
      {pending ? <><LoaderCircle aria-hidden="true" className="size-5 animate-spin" /> {working}</> : children}
    </button>
  );
}

/** Moves focus to the first field with a problem after a failed submission. */
export function useErrorFocus(state: FormState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.errors) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);
  return ref;
}
