"use client";

import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useActionState } from "react";
import { removePhoto, updateProfile, uploadPhoto } from "@/actions/account";
import { changePassword } from "@/actions/auth";
import { localeNames, routing } from "@/i18n/routing";
import type { FormState } from "@/lib/form";
import { buttonClass } from "../ui/Button";
import { Field, FormMessage, PasswordField, SubmitButton, TextField, useErrorFocus } from "../ui/Form";
import { SiteLink } from "../ui/SiteLink";

interface ProfileFormProps {
  name: string;
  phone: string;
  email: string;
}

export function ProfileForm({ name, phone, email }: ProfileFormProps) {
  const t = useTranslations("dashboard.settings");
  const common = useTranslations("common");
  const locale = useLocale();
  const [state, action] = useActionState<FormState, FormData>(updateProfile, {});
  const ref = useErrorFocus(state);
  return (
    <form ref={ref} action={action} noValidate className="grid gap-5 sm:grid-cols-2">
      <TextField label={t("name")} name="name" autoComplete="name" maxLength={80} required defaultValue={state.values?.name ?? name} error={state.errors?.name} />
      <TextField label={t("phone")} name="phone" type="tel" autoComplete="tel" maxLength={24} defaultValue={state.values?.phone ?? phone} error={state.errors?.phone} />
      <TextField label={t("email")} value={email} readOnly hint={t("emailHint")} className="[&_input]:opacity-70" />
      <Field label={t("language")} hint={t("languageHint")}>
        {(props) => (
          <select {...props} name="language" defaultValue={locale}>
            {routing.locales.map((item) => <option key={item} value={item} lang={item}>{localeNames[item]}</option>)}
          </select>
        )}
      </Field>
      <div className="grid gap-4 sm:col-span-2 sm:justify-items-start">
        <FormMessage code={state.code} success={state.ok && common("saved")} />
        <SubmitButton working={common("saving")}>{common("save")}</SubmitButton>
      </div>
    </form>
  );
}

export function PhotoForm({ url, canRemove, initials }: { url: string | null; canRemove: boolean; initials: string }) {
  const t = useTranslations("dashboard.settings");
  const common = useTranslations("common");
  const errors = useTranslations("errors");
  const [state, action] = useActionState<FormState, FormData>(uploadPhoto, {});
  return (
    <div className="flex flex-wrap items-center gap-5">
      {url ? (
        <Image src={url} alt={t("photo")} width={96} height={96} unoptimized referrerPolicy="no-referrer" className="size-24 rounded-full object-cover" />
      ) : (
        <span aria-hidden="true" className="card-title grid size-24 place-items-center rounded-full bg-violet-deep text-3xl">{initials}</span>
      )}
      <div className="grid gap-3">
        <div className="flex flex-wrap gap-3">
          <form action={action}>
            <label className={buttonClass("glass", "cursor-pointer !min-h-11 !px-5 !py-2 has-focus-visible:outline-2 has-focus-visible:outline-cyan")}>
              {t("photoUpload")}
              <input
                type="file"
                name="photo"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-describedby="photo-hint"
                onChange={(event) => event.target.files?.length && event.target.form?.requestSubmit()}
              />
            </label>
          </form>
          {canRemove && (
            <form action={removePhoto}>
              <SubmitButton working={common("saving")} variant="glass" className="!min-h-11 !px-5 !py-2">{t("photoRemove")}</SubmitButton>
            </form>
          )}
        </div>
        <p id="photo-hint" className="text-[0.95rem] text-muted">{t("photoHint")}</p>
        {state.errors?.photo && <p role="alert" className="text-[var(--danger)]">{errors("file")}</p>}
        {state.code && <FormMessage code={state.code} />}
      </div>
    </div>
  );
}

export function PasswordForm() {
  const t = useTranslations("auth");
  const settings = useTranslations("dashboard.settings");
  const common = useTranslations("common");
  const [state, action] = useActionState<FormState, FormData>(changePassword, {});
  const ref = useErrorFocus(state);
  return (
    <form ref={ref} action={action} noValidate className="grid gap-5 sm:grid-cols-2">
      <PasswordField label={settings("currentPassword")} name="current" autoComplete="current-password" required error={state.errors?.current} className="sm:col-span-2 sm:max-w-[calc(50%-0.625rem)]" />
      <PasswordField label={t("newPassword")} name="password" autoComplete="new-password" required hint={t("passwordHint")} error={state.errors?.password} />
      <PasswordField label={t("confirm")} name="confirm" autoComplete="new-password" required error={state.errors?.confirm} />
      <div className="grid gap-4 sm:col-span-2 sm:justify-items-start">
        <FormMessage code={state.code} success={state.ok && settings("passwordSaved")} />
        <SubmitButton working={common("saving")}>{common("save")}</SubmitButton>
        <p className="text-muted">
          {settings("noPassword")}{" "}
          <SiteLink href="/forgot-password" className="font-semibold text-cyan underline-offset-4 hover:underline">{settings("setPassword")}</SiteLink>
        </p>
      </div>
    </form>
  );
}
