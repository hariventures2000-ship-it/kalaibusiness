import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safePath } from "@/lib/access";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const types: EmailOtpType[] = ["invite", "recovery", "email", "magiclink"];

/** Finishes invitation and password links, and Google sign-in. */
export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const next = safePath(query.get("next"));
  const tokenHash = query.get("token_hash");
  const code = query.get("code");
  const type = types.find((item) => item === query.get("type"));
  // Google sends people back with an error when they cancel or something fails.
  const oauthError = query.get("error");
  if (oauthError) {
    if (oauthError !== "access_denied" || query.get("error_code")) console.error("[auth] Google:", query.get("error_code") ?? oauthError);
    redirect(`/login?error=${oauthError === "access_denied" && !query.get("error_code") ? "OAUTH_CANCELLED" : "OAUTH_FAILED"}`);
  }
  let done = false;
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    if (tokenHash && type) done = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
    else if (code) done = !(await supabase.auth.exchangeCodeForSession(code)).error;
  }
  redirect(done ? next : code ? "/login?error=OAUTH_FAILED" : "/login?error=LINK_EXPIRED");
}
