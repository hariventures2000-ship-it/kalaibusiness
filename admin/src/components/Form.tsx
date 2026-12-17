"use client";

import { CircleAlert, CircleCheck, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { createContext, useActionState, useContext, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { FormAction, FormState } from "@/lib/form";

const StateContext = createContext<FormState>({});

interface FormProps {
  action: FormAction;
  submit: string;
  children?: ReactNode;
  className?: string;
  /** Message after a successful save. Defaults to "Saved". */
  success?: string;
  tone?: "main" | "quiet" | "danger";
}

/** A form around a server action, with its messages, pending state, and focus handling. */
export function Form({ action, submit, children, className = "grid gap-4 sm:grid-cols-2", success, tone = "main" }: FormProps) {
  const t = useTranslations();
  const [state, formAction] = useActionState<FormState, FormData>(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.errors) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  return (
    <StateContext value={state}>
      <form ref={ref} action={formAction} noValidate className={className}>
        {children}
        <div className="col-span-full grid gap-3 justify-items-start">
          <Message code={state.code} success={state.ok ? (success ?? t("common.saved")) : undefined} />
          <Submit tone={tone}>{submit}</Submit>
        </div>
      </form>
    </StateContext>
  );
}

export function Submit({ children, tone = "main" }: { children: ReactNode; tone?: "main" | "quiet" | "danger" }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`button ${tone === "quiet" ? "button-quiet" : tone === "danger" ? "button-danger" : ""}`}>
      {pending && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Message({ code, success }: { code?: string; success?: string }) {
  const t = useTranslations("errors");
  return (
    <div role={code ? "alert" : "status"} className="empty:hidden">
      {code && (
        <p className="flex items-start gap-2.5 rounded-xl border border-danger/50 bg-danger/10 px-4 py-3 text-danger">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" /> {t(t.has(code) ? code : "GENERIC")}
        </p>
      )}
      {!code && success && (
        <p className="flex items-start gap-2.5 rounded-xl border border-[#7be8a4]/45 bg-[#7be8a4]/10 px-4 py-3 text-[#b8f5cf]">
          <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" /> {success}
        </p>
      )}
    </div>
  );
}

interface FieldProps {
  label: ReactNode;
  name: string;
  hint?: ReactNode;
  /** Takes the full width of the form. */
  wide?: boolean;
}

function useField(name: string, hint: unknown) {
  const state = useContext(StateContext);
  const id = useId();
  const error = state.errors?.[name];
  return {
    id, error,
    value: state.ok ? undefined : state.values?.[name],
    control: {
      id, name,
      "aria-invalid": error ? (true as const) : undefined,
      "aria-describedby": [error && `${id}-e`, hint && `${id}-h`].filter(Boolean).join(" ") || undefined,
      className: "field",
    },
  };
}

function Wrap({ id, label, hint, error, wide, children }: Omit<FieldProps, "name"> & { id: string; error?: string; children: ReactNode }) {
  const t = useTranslations("errors");
  return (
    <div className={`min-w-0 ${wide ? "col-span-full" : ""}`}>
      <label htmlFor={id} className="mb-1.5 block font-medium">{label}</label>
      {children}
      {hint && <p id={`${id}-h`} className="mt-1 text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-e`} className="mt-1 text-danger">{t(t.has(error) ? error : "GENERIC")}</p>}
    </div>
  );
}

export function Input({ label, name, hint, wide, defaultValue, ...input }: FieldProps & ComponentProps<"input">) {
  const { id, error, value, control } = useField(name, hint);
  return (
    <Wrap id={id} label={label} hint={hint} error={error} wide={wide}>
      <input {...input} {...control} defaultValue={value ?? defaultValue} />
    </Wrap>
  );
}

export function Area({ label, name, hint, wide = true, defaultValue, ...area }: FieldProps & ComponentProps<"textarea">) {
  const { id, error, value, control } = useField(name, hint);
  return (
    <Wrap id={id} label={label} hint={hint} error={error} wide={wide}>
      <textarea rows={3} {...area} {...control} defaultValue={value ?? defaultValue} />
    </Wrap>
  );
}

interface SelectProps extends FieldProps {
  options: { value: string; label: string; disabled?: boolean }[];
  defaultValue?: string;
  /** Text of an empty first choice. */
  empty?: string;
}

export function Select({ label, name, hint, wide, options, defaultValue = "", empty }: SelectProps) {
  const { id, error, value, control } = useField(name, hint);
  const selected = value ?? defaultValue;
  return (
    <Wrap id={id} label={label} hint={hint} error={error} wide={wide}>
      {/* The key makes the browser show a value that changed after saving. */}
      <select key={selected} {...control} defaultValue={selected}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((option) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
      </select>
    </Wrap>
  );
}

export function Checkbox({ label, name, value = "on", defaultChecked, hint }: Omit<FieldProps, "wide"> & { value?: string; defaultChecked?: boolean }) {
  const state = useContext(StateContext);
  const checked = state.values && !state.ok && value === "on" ? state.values[name] === "on" : defaultChecked;
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
      <input key={String(checked)} type="checkbox" name={name} value={value} defaultChecked={checked} className="mt-0.5 size-5 shrink-0 accent-violet" />
      <span>{label}{hint && <span className="block text-sm text-muted">{hint}</span>}</span>
    </label>
  );
}

export function PasswordInput({ label, name, hint, autoComplete }: FieldProps & { autoComplete: string }) {
  const t = useTranslations("auth");
  const { id, error, control } = useField(name, hint);
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <div className="relative">
        <input {...control} type={visible ? "text" : "password"} autoComplete={autoComplete} className="field !pr-12" />
        <button type="button" onClick={() => setVisible((value) => !value)} aria-label={t(visible ? "hide" : "show")} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-white">
          <Icon aria-hidden="true" className="size-5" />
        </button>
      </div>
    </Wrap>
  );
}

interface ActionButtonProps {
  action: FormAction;
  label: string;
  /** Sent with the action. */
  fields?: Record<string, string>;
  /** When set, a second press is needed, next to this question. */
  confirm?: string;
  tone?: "main" | "quiet" | "danger";
}

/** One-press action. The message appears beside the button. */
export function ActionButton({ action, label, fields = {}, confirm, tone = "quiet" }: ActionButtonProps) {
  const t = useTranslations("common");
  const [state, formAction] = useActionState<FormState, FormData>(action, {});
  const [asking, setAsking] = useState(false);
  return (
    <form action={(form) => { setAsking(false); formAction(form); }} className="flex flex-wrap items-center gap-3">
      {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {confirm && !asking ? (
        <button type="button" onClick={() => setAsking(true)} className={`button ${tone === "danger" ? "button-danger" : tone === "quiet" ? "button-quiet" : ""}`}>{label}</button>
      ) : (
        <>
          {confirm && <span>{confirm}</span>}
          <Submit tone={confirm ? "danger" : tone}>{confirm ? t("yes") : label}</Submit>
          {confirm && <button type="button" onClick={() => setAsking(false)} className="button button-quiet">{t("no")}</button>}
        </>
      )}
      <Message code={state.code} />
    </form>
  );
}

/** Chooses files and sends them straight away. */
export function UploadButton({ action, label, accept, fields = {} }: { action: FormAction; label: string; accept: string; fields?: Record<string, string> }) {
  const t = useTranslations("common");
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3">
      {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <label className="button button-quiet cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-cyan">
        {pending && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
        {pending ? t("uploading") : label}
        <input type="file" name="file" accept={accept} disabled={pending} className="sr-only" onChange={(event) => event.target.files?.length && event.target.form?.requestSubmit()} />
      </label>
      <Message code={state.code} />
    </form>
  );
}
