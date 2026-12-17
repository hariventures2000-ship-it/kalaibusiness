"use server";

import type { AuthError } from "@supabase/supabase-js";
import { getLocale } from "next-intl/server";
import { redirect as redirectAway } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { getAccount, isRecentSession, safePath } from "@/lib/auth";
import { EMAIL, isPhone } from "@/lib/enquiry";
import { isStrongPassword, readSecret, readText, type FormState } from "@/lib/form";
import { takeRateLimit } from "@/lib/rate-limit";
import { siteUrl } from "@/lib/seo";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const TEN_MINUTES = 600;

/** Where emailed links and Google return to. The address always has a query, so templates can append to it. */
const callbackUrl = (locale: string, next: string) =>
  `${siteUrl}/auth/callback?locale=${locale}&next=${encodeURIComponent(next)}`;

/** Turns an auth server error into a message that does not reveal whether an account exists. */
function codeFor(error: AuthError): string {
  switch (error.code) {
    case "invalid_credentials":
    case "user_not_found":
      return "INVALID_LOGIN";
    case "email_not_confirmed":
      return "EMAIL_NOT_CONFIRMED";
    case "weak_password":
      return "WEAK_PASSWORD";
    case "same_password":
      return "SAME_PASSWORD";
    case "user_banned":
      return "ACCOUNT_DISABLED";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "RATE_LIMITED";
    default:
      console.error("[auth]", error.code ?? error.name, error.message);
      return "GENERIC";
  }
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  if (!isSupabaseConfigured) return { code: "NOT_CONFIGURED" };
  const email = readText(form, "email", 254).toLowerCase();
  const password = readSecret(form, "password");
  const values = { email };
  const errors: Record<string, string> = {};
  if (!EMAIL.test(email)) errors.email = "email";
  if (!password) errors.password = "passwordRequired";
  if (Object.keys(errors).length) return { errors, values };

  // Counted per visitor and per account, so neither one visitor nor many can guess a password quickly.
  if (!(await takeRateLimit("sign-in", 15, TEN_MINUTES)) || !(await takeRateLimit("sign-in-account", 20, TEN_MINUTES, email))) {
    return { code: "RATE_LIMITED", values };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { code: codeFor(error), values };
  return redirect({ href: safePath(form.get("next")), locale: await getLocale() });
}

export async function register(_: FormState, form: FormData): Promise<FormState> {
  if (!isSupabaseConfigured) return { code: "NOT_CONFIGURED" };
  const values = {
    name: readText(form, "name", 200),
    email: readText(form, "email", 300).toLowerCase(),
    phone: readText(form, "phone", 40),
  };
  const password = readSecret(form, "password");
  const errors: Record<string, string> = {};
  if (values.name.length < 2 || values.name.length > 80) errors.name = "name";
  if (!EMAIL.test(values.email) || values.email.length > 254) errors.email = "email";
  if (!isPhone(values.phone)) errors.phone = "phone";
  if (!isStrongPassword(password)) errors.password = "password";
  if (readSecret(form, "confirm") !== password) errors.confirm = "confirm";
  if (form.get("terms") !== "on") errors.terms = "terms";
  if (Object.keys(errors).length) return { errors, values };
  if (!(await takeRateLimit("register", 5, 3600))) return { code: "RATE_LIMITED", values };

  const locale = await getLocale();
  const next = safePath(form.get("next"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: values.email,
    password,
    options: {
      emailRedirectTo: callbackUrl(locale, next),
      // Plain details only. The database ignores anything here that looks like a role.
      data: { full_name: values.name, phone: values.phone, preferred_language: locale },
    },
  });
  // An address that is already registered gets the same answer as a new one.
  if (error && error.code !== "user_already_exists" && error.code !== "email_exists") return { code: codeFor(error), values };
  if (data.session) return redirect({ href: next, locale });
  return { ok: true, values: { email: values.email } };
}

/**
 * Whether Google is switched on in Supabase. Without this check a visitor would land on a bare
 * error page from the auth server. Unknown (null) when the settings cannot be read.
 */
async function isGoogleEnabled(): Promise<boolean | null> {
  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey },
      // Not cached: right after Google is switched on, the very next click must work.
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
    const settings = (await response.json()) as { external?: { google?: boolean } };
    return settings.external?.google ?? null;
  } catch {
    return null;
  }
}

export async function signInWithGoogle(form: FormData): Promise<void> {
  const locale = await getLocale();
  const next = safePath(form.get("next"));
  const fail = (code: string) => redirect({ href: { pathname: "/login", query: { error: code, next } }, locale });
  if (!isSupabaseConfigured) return fail("NOT_CONFIGURED");
  if (!(await takeRateLimit("google", 20, TEN_MINUTES))) return fail("RATE_LIMITED");
  if ((await isGoogleEnabled()) === false) return fail("GOOGLE_OFF");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl(locale, next), queryParams: { prompt: "select_account" }, skipBrowserRedirect: true },
  });
  if (error || !data.url) {
    console.error("[auth] Google:", error?.code ?? error?.message ?? "no address");
    return fail("OAUTH_FAILED");
  }
  redirectAway(data.url);
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  if (!isSupabaseConfigured) return { code: "NOT_CONFIGURED" };
  const email = readText(form, "email", 254).toLowerCase();
  if (!EMAIL.test(email)) return { errors: { email: "email" }, values: { email } };
  if (!(await takeRateLimit("reset", 5, 3600)) || !(await takeRateLimit("reset-account", 3, 3600, email))) {
    return { code: "RATE_LIMITED", values: { email } };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: callbackUrl(await getLocale(), "/reset-password") });
  // Logged but not shown, so the answer never reveals whether the address has an account.
  if (error) console.error("[auth] Password reset:", error.code ?? error.message);
  return { ok: true, values: { email } };
}

function checkNewPassword(form: FormData) {
  const password = readSecret(form, "password");
  const errors: Record<string, string> = {};
  if (!isStrongPassword(password)) errors.password = "password";
  if (readSecret(form, "confirm") !== password) errors.confirm = "confirm";
  return { password, errors };
}

/** Second half of a password reset: the emailed link has just signed this person in. */
export async function resetPassword(_: FormState, form: FormData): Promise<FormState> {
  if (!isSupabaseConfigured) return { code: "NOT_CONFIGURED" };
  const { password, errors } = checkNewPassword(form);
  if (Object.keys(errors).length) return { errors };
  if (!(await isRecentSession())) return { code: "LINK_EXPIRED" };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { code: codeFor(error) };
  // Anyone else who was signed in with the old password is signed out.
  await supabase.auth.signOut({ scope: "others" });
  return redirect({ href: "/dashboard", locale: await getLocale() });
}

/** Changes the password from the account settings. The current one must be given again. */
export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const account = await getAccount();
  if (account?.profile.status !== "active" || !account.profile.email) return { code: "NOT_ALLOWED" };
  const current = readSecret(form, "current");
  const { password, errors } = checkNewPassword(form);
  if (!current) errors.current = "passwordRequired";
  if (Object.keys(errors).length) return { errors };
  if (!(await takeRateLimit("change-password", 5, TEN_MINUTES, account.profile.id))) return { code: "RATE_LIMITED" };

  const supabase = await createClient();
  const { error: wrong } = await supabase.auth.signInWithPassword({ email: account.profile.email, password: current });
  if (wrong) return wrong.code === "invalid_credentials" ? { errors: { current: "WRONG_PASSWORD" } } : { code: codeFor(wrong) };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { code: codeFor(error) };
  await supabase.auth.signOut({ scope: "others" });
  return { ok: true };
}

export async function signOut(): Promise<void> {
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    await supabase.auth.signOut({ scope: "local" });
  }
  redirect({ href: "/", locale: await getLocale() });
}
