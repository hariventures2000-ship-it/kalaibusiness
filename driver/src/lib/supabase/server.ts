import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { sessionCookieOptions, supabaseAnonKey, supabaseUrl } from "./config";

/** Acts as the signed-in visitor. Row level security decides what they can reach. */
export async function createClient() {
  const store = await cookies();
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookieOptions: sessionCookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Pages cannot set cookies while rendering; the proxy refreshes the session instead.
        }
      },
    },
  });
}

/**
 * Used here only to share rate-limit counts between servers. Every driver action runs as the
 * driver, so the database's own rules always apply. Returns null when the key is not set,
 * and rate limits are then counted on each server separately.
 */
export function createServiceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !key) return null;
  return createPlainClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
