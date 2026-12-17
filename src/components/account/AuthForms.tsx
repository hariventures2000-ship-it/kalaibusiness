"use client";

import { MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, type ReactNode } from "react";
import { register, requestPasswordReset, resetPassword, signIn, signInWithGoogle } from "@/actions/auth";
import type { FormState } from "@/lib/form";
import { FormMessage, PasswordField, SubmitButton, TextField, useErrorFocus } from "../ui/Form";
import { SiteLink } from "../ui/SiteLink";

const link = "font-semibold text-cyan underline-offset-4 hover:underline";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.5-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8L20 3.2A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
    </svg>
  );
}

function GoogleButton({ next }: { next: string }) {
  const t = useTranslations("auth");
  return (
    <>
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
        <SubmitButton working={t("working")} variant="glass" className="w-full">
          <GoogleIcon /> {t("google")}
        </SubmitButton>
      </form>
      <p className="my-5 flex items-center gap-4 text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
        {t("or")}
      </p>
    </>
  );
}

function Sent({ title, text }: { title: string; text: string }) {
  return (
    <div role="status" className="grid justify-items-center py-6 text-center">
      <MailCheck aria-hidden="true" strokeWidth={1.4} className="size-14 text-cyan" />
      <h2 className="card-title mt-5 text-2xl">{title}</h2>
      <p className="mt-3 max-w-[40ch] break-words text-muted">{text}</p>
    </div>
  );
}

export function LoginForm({ next, error }: { next: string; error?: string }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState<FormState, FormData>(signIn, { code: error });
  const ref = useErrorFocus(state);
  return (
    <>
      <GoogleButton next={next} />
      <form ref={ref} action={action} noValidate className="grid gap-5">
        <input type="hidden" name="next" value={next} />
        <TextField label={t("email")} name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} error={state.errors?.email} />
        <PasswordField label={t("password")} name="password" autoComplete="current-password" required error={state.errors?.password} />
        <p className="-mt-2 text-right">
          <SiteLink href="/forgot-password" className={link}>{t("login.forgot")}</SiteLink>
        </p>
        <FormMessage code={state.code} />
        <SubmitButton working={t("working")}>{t("login.submit")}</SubmitButton>
      </form>
      <p className="mt-6 text-center text-muted">
        {t("login.noAccount")}{" "}
        <SiteLink href={`/register?next=${encodeURIComponent(next)}`} className={link}>{t("login.create")}</SiteLink>
      </p>
    </>
  );
}

function LegalLink({ href, children }: { href: string; children: ReactNode }) {
  return <SiteLink href={href} target="_blank" className={link}>{children}</SiteLink>;
}

export function RegisterForm({ next }: { next: string }) {
  const t = useTranslations("auth");
  const problem = useTranslations("errors");
  const [state, action] = useActionState<FormState, FormData>(register, {});
  const ref = useErrorFocus(state);
  const { values, errors } = state;

  return (
    <>
      {state.ok ? (
        <Sent title={t("register.doneTitle")} text={t("register.doneText", { email: values?.email ?? "" })} />
      ) : (
        <>
          <GoogleButton next={next} />
          <form ref={ref} action={action} noValidate className="grid gap-5 sm:grid-cols-2">
            <input type="hidden" name="next" value={next} />
            <TextField label={t("register.name")} name="name" autoComplete="name" maxLength={80} required defaultValue={values?.name} error={errors?.name} className="sm:col-span-2" />
            <TextField label={t("email")} name="email" type="email" autoComplete="email" maxLength={254} required defaultValue={values?.email} error={errors?.email} />
            <TextField label={t("register.phone")} name="phone" type="tel" autoComplete="tel" maxLength={24} required defaultValue={values?.phone} error={errors?.phone} />
            <PasswordField label={t("password")} name="password" autoComplete="new-password" required hint={t("passwordHint")} error={errors?.password} />
            <PasswordField label={t("confirm")} name="confirm" autoComplete="new-password" required error={errors?.confirm} />
            <div className="sm:col-span-2">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  name="terms"
                  required
                  aria-invalid={errors?.terms ? true : undefined}
                  aria-describedby={errors?.terms ? "terms-error" : undefined}
                  className="mt-0.5 size-6 shrink-0 accent-violet"
                />
                <span>{t.rich("register.accept", {
                  terms: (text) => <LegalLink href="/terms">{text}</LegalLink>,
                  privacy: (text) => <LegalLink href="/privacy-policy">{text}</LegalLink>,
                })}</span>
              </label>
              {errors?.terms && <p id="terms-error" className="mt-1.5 text-[var(--danger)]">{problem("terms")}</p>}
            </div>
            <div className="grid gap-5 sm:col-span-2">
              <FormMessage code={state.code} />
              <SubmitButton working={t("working")}>{t("register.submit")}</SubmitButton>
            </div>
          </form>
        </>
      )}
      <p className="mt-6 text-center text-muted">
        {t("register.haveAccount")}{" "}
        <SiteLink href={`/login?next=${encodeURIComponent(next)}`} className={link}>{t("login.submit")}</SiteLink>
      </p>
    </>
  );
}

export function ForgotForm() {
  const t = useTranslations("auth");
  const [state, action] = useActionState<FormState, FormData>(requestPasswordReset, {});
  const ref = useErrorFocus(state);
  return (
    <>
      {state.ok ? (
        <Sent title={t("forgot.doneTitle")} text={t("forgot.doneText", { email: state.values?.email ?? "" })} />
      ) : (
        <form ref={ref} action={action} noValidate className="grid gap-5">
          <TextField label={t("email")} name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} error={state.errors?.email} />
          <FormMessage code={state.code} />
          <SubmitButton working={t("working")}>{t("forgot.submit")}</SubmitButton>
        </form>
      )}
      <p className="mt-6 text-center">
        <SiteLink href="/login" className={link}>{t("login.submit")}</SiteLink>
      </p>
    </>
  );
}

export function ResetForm() {
  const t = useTranslations("auth");
  const [state, action] = useActionState<FormState, FormData>(resetPassword, {});
  const ref = useErrorFocus(state);
  return (
    <form ref={ref} action={action} noValidate className="grid gap-5">
      <PasswordField label={t("newPassword")} name="password" autoComplete="new-password" required hint={t("passwordHint")} error={state.errors?.password} />
      <PasswordField label={t("confirm")} name="confirm" autoComplete="new-password" required error={state.errors?.confirm} />
      <FormMessage code={state.code} />
      <SubmitButton working={t("working")}>{t("reset.submit")}</SubmitButton>
    </form>
  );
}
