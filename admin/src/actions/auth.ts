"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { LOCALE_COOKIE, toLocale } from "@/i18n/locales";
import { BUSINESS_COOKIE, businessSlugs, checkOwner, safePath } from "@/lib/access";
import { databaseCode } from "@/lib/database-error";
import { EMAIL, isPhone, isStrongPassword, type FormState } from "@/lib/form";
import { callbackUrl } from "@/lib/invite";
import { takeRateLimit } from "@/lib/rate-limit";
import { maskEmail, recordSecurityEvent } from "@/lib/security-log";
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
  if (!(await takeRateLimit("admin-sign-in", 10, 600)) || !(await takeRateLimit("sign-in-account", 20, 600, email))) {
    return { code: "RATE_LIMITED", values };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    await recordSecurityEvent("sign_in_failed", { detail: maskEmail(email) });
    return { code: authCode(error), values };
  }
  const owner = await checkOwner();
  if (!owner) {
    // The password was right, but customers, drivers and disabled accounts get no session here.
    await supabase.auth.signOut({ scope: "local" });
    return { code: "NOT_OWNER", values };
  }
  await recordSecurityEvent("sign_in", { actor: owner.id, detail: "password" });
  redirect(safePath(form.get("next")));
}

/**
 * Starts Google sign-in. Google only proves who someone is: the callback then checks in the
 * database that they are the owner, and signs everyone else straight out.
 */
export async function signInWithGoogle(form: FormData): Promise<void> {
  const next = safePath(form.get("next"));
  const fail = (code: string) => redirect(`/login?error=${code}&next=${encodeURIComponent(next)}`);
  if (!isSupabaseConfigured) fail("NOT_CONFIGURED");
  if (!(await takeRateLimit("admin-google", 20, 600))) fail("RATE_LIMITED");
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

/** Sets a password after a reset link, or changes it with the current one. */
export async function setPassword(_: FormState, form: FormData): Promise<FormState> {
  const account = await checkOwner();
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
  await recordSecurityEvent(typeof current === "string" ? "password_changed" : "password_reset", { actor: account.id });
  if (typeof current === "string") return { ok: true };
  redirect("/");
}

export async function updateAccount(_: FormState, form: FormData): Promise<FormState> {
  const account = await checkOwner();
  if (!account) return { code: "NOT_ALLOWED" };
  const name = text(form, "name").replace(/\s+/g, " ").trim();
  const phone = text(form, "phone").trim();
  const errors: Record<string, string> = {};
  if (name.length < 2 || name.length > 80) errors.name = "required";
  if (phone && !isPhone(phone)) errors.phone = "phone";
  if (Object.keys(errors).length) return { errors, values: { name, phone } };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ full_name: name, phone: phone || null }).eq("id", account.id);
  if (error) return { code: databaseCode(error), values: { name, phone } };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function signOut(): Promise<void> {
  const owner = await checkOwner();
  if (owner) await recordSecurityEvent("sign_out", { actor: owner.id });
  if (isSupabaseConfigured) await (await createClient()).auth.signOut({ scope: "local" });
  redirect("/login");
}

/** Ends every other session of the owner, for example on a lost phone. */
export async function signOutOthers(): Promise<FormState> {
  const owner = await checkOwner();
  if (!owner) return { code: "NOT_ALLOWED" };
  const { error } = await (await createClient()).auth.signOut({ scope: "others" });
  if (error) return { code: "GENERIC" };
  await recordSecurityEvent("sign_out", { actor: owner.id, detail: "other devices" });
  return { ok: true };
}

/** Remembers the business chosen in the header. An unknown value means all of them. */
export async function chooseBusiness(form: FormData): Promise<void> {
  const value = businessSlugs.find((slug) => slug === form.get("business")) ?? "";
  (await cookies()).set(BUSINESS_COOKIE, value, { path: "/", maxAge: value ? 31_536_000 : 0, sameSite: "lax", httpOnly: true });
  revalidatePath("/", "layout");
}

export async function setLanguage(form: FormData): Promise<void> {
  (await cookies()).set(LOCALE_COOKIE, toLocale(form.get("locale")), { path: "/", maxAge: 31_536_000, sameSite: "lax" });
  revalidatePath("/", "layout");
}
