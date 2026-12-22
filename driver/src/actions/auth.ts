"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { LOCALE_COOKIE, toLocale } from "@/i18n/locales";
import { getAccount, safePath } from "@/lib/access";
import { EMAIL, isStrongPassword, type FormState } from "@/lib/form";
import { callbackUrl } from "@/lib/urls";
import { takeRateLimit } from "@/lib/rate-limit";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

function authCode(error: { code?: string; message: string }): string {
  const known: Record<string, string> = {
    invalid_credentials: "INVALID_LOGIN", user_not_found: "INVALID_LOGIN", email_not_confirmed: "INVALID_LOGIN",
    weak_password: "WEAK_PASSWORD", same_password: "SAME_PASSWORD", user_banned: "ACCOUNT_DISABLED",
    over_request_rate_limit: "RATE_LIMITED", over_email_send_rate_limit: "RATE_LIMITED",
  };
  if (error.code && known[error.code]) return known[error.code];
  console.error("[auth]", error.code, error.message);
  return "GENERIC";
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  if (!isSupabaseConfigured) return { code: "NOT_CONFIGURED" };
  const email = text(form, "email").trim().toLowerCase();
  const password = text(form, "password");
  const values = { email };
  if (!EMAIL.test(email) || email.length > 254) return { errors: { email: "email" }, values };
  if (!password) return { errors: { password: "required" }, values };
  if (!(await takeRateLimit("driver-sign-in", 10, 600)) || !(await takeRateLimit("sign-in-account", 20, 600, email))) {
    return { code: "RATE_LIMITED", values };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { code: authCode(error), values };
  redirect(safePath(form.get("next")));
}

/**
 * Starts Google sign-in. Google only proves who someone is: only accounts that staff linked to
 * a driver record can open this portal. Anyone else sees "No access".
 */
export async function signInWithGoogle(form: FormData): Promise<void> {
  const next = safePath(form.get("next"));
  const fail = (code: string) => redirect(`/login?error=${code}&next=${encodeURIComponent(next)}`);
  if (!isSupabaseConfigured) fail("NOT_CONFIGURED");
  if (!(await takeRateLimit("driver-google", 20, 600))) fail("RATE_LIMITED");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl(next), queryParams: { prompt: "select_account" }, skipBrowserRedirect: true },
  });
  if (error || !data.url) {
    console.error("[auth] Google:", error?.code ?? error?.message ?? "no address");
    fail("OAUTH_FAILED");
  }
  redirect(data.url!);
}

export async function requestReset(_: FormState, form: FormData): Promise<FormState> {
  if (!isSupabaseConfigured) return { code: "NOT_CONFIGURED" };
  const email = text(form, "email").trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) return { errors: { email: "email" }, values: { email } };
  if (!(await takeRateLimit("reset", 5, 3600)) || !(await takeRateLimit("reset-account", 3, 3600, email))) return { code: "RATE_LIMITED" };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: callbackUrl("/set-password") });
  // Logged but not shown, so the answer never reveals who has an account.
  if (error) console.error("[auth] Password reset:", error.code ?? error.message);
  return { ok: true };
}

/** True when the person signed in, or opened an emailed link, within the last hour. */
async function isRecentSession(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const methods = (data?.claims.amr ?? []) as (string | { timestamp: number })[];
  const latest = Math.max(0, ...methods.map((item) => (typeof item === "string" ? 0 : item.timestamp)));
  return Date.now() / 1000 - latest < 3600;
}

/** Sets a password after an invitation or reset link, or changes it with the current one. */
export async function setPassword(_: FormState, form: FormData): Promise<FormState> {
  const account = await getAccount();
  if (!account) return { code: "LINK_EXPIRED" };
  const password = text(form, "password");
  const current = form.get("current");
  const errors: Record<string, string> = {};
  if (!isStrongPassword(password)) errors.password = "password";
  if (text(form, "confirm") !== password) errors.confirm = "confirm";
  if (current === "") errors.current = "required";
  if (Object.keys(errors).length) return { errors };
  if (!(await takeRateLimit("change-password", 5, 600, account.id))) return { code: "RATE_LIMITED" };

  const supabase = await createClient();
  if (typeof current === "string") {
    const { error } = await supabase.auth.signInWithPassword({ email: account.email, password: current });
    if (error) return { errors: { current: "WRONG_PASSWORD" } };
  } else if (!(await isRecentSession())) {
    return { code: "LINK_EXPIRED" };
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { code: authCode(error) };
  await supabase.auth.signOut({ scope: "others" });
  if (typeof current === "string") return { ok: true };
  redirect("/");
}

export async function signOut(): Promise<void> {
  if (isSupabaseConfigured) await (await createClient()).auth.signOut({ scope: "local" });
  redirect("/login");
}

export async function setLanguage(form: FormData): Promise<void> {
  (await cookies()).set(LOCALE_COOKIE, toLocale(form.get("locale")), { path: "/", maxAge: 31_536_000, sameSite: "lax" });
  revalidatePath("/", "layout");
}
