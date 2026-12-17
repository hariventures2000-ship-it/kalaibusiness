"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { LOCALE_COOKIE, toLocale } from "@/i18n/locales";
import { getAccount, safePath } from "@/lib/access";
import { databaseCode } from "@/lib/database-error";
import { EMAIL, isPhone, isStrongPassword, type FormState } from "@/lib/form";
import { callbackUrl } from "@/lib/invite";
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
  if (!(await takeRateLimit("admin-sign-in", 10, 600)) || !(await takeRateLimit("sign-in-account", 20, 600, email))) {
    return { code: "RATE_LIMITED", values };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { code: authCode(error), values };
  redirect(safePath(form.get("next")));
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

export async function updateAccount(_: FormState, form: FormData): Promise<FormState> {
  const account = await getAccount();
  if (!account?.isActive) return { code: "NOT_ALLOWED" };
  const name = text(form, "name").replace(/\s+/g, " ").trim();
  const phone = text(form, "phone").trim();
  const errors: Record<string, string> = {};
  if (name.length < 2 || name.length > 80) errors.name = "required";
  if (phone ? !isPhone(phone) : account.role === "DRIVER") errors.phone = "phone";
  if (Object.keys(errors).length) return { errors, values: { name, phone } };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ full_name: name, phone: phone || null }).eq("id", account.id);
  if (error) return { code: databaseCode(error), values: { name, phone } };
  if (account.role === "DRIVER") {
    // Customers and staff see the number on the driver record.
    const { error: driverError } = await supabase.rpc("driver_update_phone", { p_phone: phone });
    if (driverError) return { code: databaseCode(driverError) };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function signOut(): Promise<void> {
  if (isSupabaseConfigured) await (await createClient()).auth.signOut({ scope: "local" });
  redirect("/login");
}

export async function setLanguage(form: FormData): Promise<void> {
  (await cookies()).set(LOCALE_COOKIE, toLocale(form.get("locale")), { path: "/", maxAge: 31_536_000, sameSite: "lax" });
  revalidatePath("/", "layout");
}
