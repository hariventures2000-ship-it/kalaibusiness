import type { EmailOtpType } from "@supabase/supabase-js";
import { hasLocale } from "next-intl";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { safePath } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const emailTypes: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

/** Finishes Google sign-in and emailed links, then continues to the page the visitor wanted. */
export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const asked = query.get("locale") ?? request.cookies.get("NEXT_LOCALE")?.value;
  const locale = hasLocale(routing.locales, asked) ? asked : routing.defaultLocale;
  const next = safePath(query.get("next"));
  const code = query.get("code");
  const tokenHash = query.get("token_hash");
  const type = emailTypes.find((item) => item === query.get("type"));

  let problem: string | null = "OAUTH_FAILED";
  if (!isSupabaseConfigured) {
    problem = "NOT_CONFIGURED";
  } else if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    // Without this browser's half of the code, the link was opened on another device. By then
    // the auth server has already confirmed the email, so signing in is all that is left.
    if (!error) problem = null;
    else if (next === "/reset-password") problem = "LINK_EXPIRED";
    else problem = /verifier/i.test(`${error.code} ${error.message}`) ? "CONFIRM_ELSEWHERE" : "OAUTH_FAILED";
  } else if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    problem = error ? "LINK_EXPIRED" : null;
  } else if (query.get("error_code") === "otp_expired") {
    problem = "LINK_EXPIRED";
  } else if (query.get("error") === "access_denied" && !query.get("error_code")) {
    // Google's own "Cancel" button.
    problem = "OAUTH_CANCELLED";
  } else if (query.get("error")) {
    console.error("[auth] Callback:", query.get("error_code") ?? query.get("error"));
  }

  if (!problem) problem = await checkProfile();
  if (!problem) redirect(`/${locale}${next}`);
  redirect(`/${locale}/login?${new URLSearchParams({ error: problem, next })}`);
}

/**
 * The database creates every profile when the account is created. If one is missing, the
 * database setup is incomplete, so the visitor is signed out again with a clear message
 * instead of reaching a dashboard that cannot work.
 */
async function checkProfile(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return "OAUTH_FAILED";
  const { data: profile, error } = await supabase.from("profiles").select("id").eq("id", data.user.id).maybeSingle();
  if (profile) return null;
  console.error("[auth] No profile after sign-in:", error?.code ?? "missing row");
  await supabase.auth.signOut({ scope: "local" });
  return "PROFILE_FAILED";
}
