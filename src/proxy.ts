import { createServerClient, type CookieOptions } from "@supabase/ssr";
import createIntlMiddleware from "next-intl/middleware";
import { NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { isSupabaseConfigured, sessionCookieOptions, supabaseAnonKey, supabaseUrl } from "./lib/supabase/config";

const handleLocale = createIntlMiddleware(routing);

/** Runs before every page: refreshes the session, picks the language, and sets the security policy. */
export async function proxy(request: NextRequest) {
  const refreshed: { name: string; value: string; options: CookieOptions }[] = [];

  if (isSupabaseConfigured && request.cookies.getAll().some(({ name }) => name.startsWith("sb-"))) {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookieOptions: sessionCookieOptions,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          refreshed.push(...list);
        },
      },
    });
    // Renews an expiring session. Pages still check access themselves.
    await supabase.auth.getClaims().catch(() => null);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const isHttps = (request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol).startsWith("https");
  const supabaseOrigin = isSupabaseConfigured ? ` ${new URL(supabaseUrl).origin}` : "";
  // Razorpay Checkout opens in a frame and reports back to its own servers.
  const razorpay = /^rzp_(test|live)_\w+$/.test(process.env.RAZORPAY_KEY_ID ?? "");

  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // Inline style attributes are needed by the animation library; <style> tags still need the nonce.
    "style-src 'self' 'unsafe-inline'",
    `style-src-elem 'self' ${isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "style-src-attr 'unsafe-inline'",
    // Google profile pictures come from googleusercontent.com.
    `img-src 'self' data: blob:${supabaseOrigin}${isSupabaseConfigured ? " https://*.googleusercontent.com" : ""}${razorpay ? " https://cdn.razorpay.com" : ""}`,
    "font-src 'self'",
    `connect-src 'self'${isDev ? " ws: wss:" : ""}${razorpay ? " https://api.razorpay.com https://lumberjack.razorpay.com" : ""}`,
    `frame-src https://www.google.com https://maps.google.com${razorpay ? " https://api.razorpay.com https://checkout.razorpay.com" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    // "Continue with Google" leaves through Supabase.
    `form-action 'self'${supabaseOrigin} https://accounts.google.com`,
    "frame-ancestors 'none'",
    ...(isHttps ? ["upgrade-insecure-requests"] : []),
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  // Lets the account layout send people back to the page they asked for after signing in.
  headers.set("x-path", request.nextUrl.pathname.replace(/^\/(en|ta)(?=\/|$)/, "") || "/");
  headers.set("Content-Security-Policy", csp);
  // English is the default for everyone; only the visitor's own choice (a cookie) changes it.
  headers.delete("accept-language");

  const response = handleLocale(new NextRequest(request.url, { headers }));
  refreshed.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!api|auth/|_next|opengraph-image|.*\\..*).*)"],
};
