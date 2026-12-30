import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, sessionCookieOptions, supabaseAnonKey, supabaseUrl } from "./lib/supabase/config";

/** Runs before every page: refreshes the session and sets the security policy. */
export async function proxy(request: NextRequest) {
  const refreshed: { name: string; value: string; options: CookieOptions }[] = [];

  if (isSupabaseConfigured && request.cookies.getAll().some(({ name }) => name.startsWith(sessionCookieOptions.name))) {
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
    // Renews an expiring session. Pages and actions still check access themselves.
    await supabase.auth.getClaims().catch(() => null);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const isHttps = (request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol).startsWith("https");
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // Live tracking map tiles come through this portal's own server (app/api/tiles).
    `img-src 'self' data: blob:${isSupabaseConfigured ? ` ${new URL(supabaseUrl).origin}` : ""}`,
    "font-src 'self'",
    `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    // Google sign-in leaves through Supabase to Google, so both may receive the redirect.
    `form-action 'self'${isSupabaseConfigured ? ` ${new URL(supabaseUrl).origin}` : ""} https://accounts.google.com`,
    "frame-ancestors 'none'",
    ...(isHttps ? ["upgrade-insecure-requests"] : []),
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  headers.set("x-path", request.nextUrl.pathname);
  const response = NextResponse.next({ request: { headers } });
  refreshed.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = { matcher: ["/((?!auth/|_next|.*\\..*).*)"] };
