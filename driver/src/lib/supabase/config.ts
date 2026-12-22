export const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");

// The publishable key ("sb_publishable_...") or, on older projects, the anon key. Both are safe in a browser.
// Written out in full so Next.js can include them in the build.
const publicKey = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();

/** True for a key that bypasses every database rule, which must never be public. */
function isSecretKey(key: string): boolean {
  if (key.startsWith("sb_secret_")) return true;
  try {
    const part = key.split(".")[1]?.replace(/-/g, "+").replace(/_/g, "/");
    return Boolean(part) && (JSON.parse(atob(part)) as { role?: string }).role === "service_role";
  } catch {
    return false;
  }
}

const leaked = isSecretKey(publicKey);
if (leaked) {
  // Name only, never the value. The site then runs as if Supabase were not set up.
  console.error("[supabase] NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY holds a SECRET key. Replace it with the publishable (anon) key and rotate the secret key.");
}

export const supabaseAnonKey = leaked ? "" : publicKey;

/** Until both values are set, the site works without accounts and says so where it matters. */
export const isSupabaseConfigured = Boolean(/^https?:\/\/[^\s/]+$/.test(supabaseUrl) && supabaseAnonKey);

/** Address of a picture in the public "media" bucket. */
export const mediaUrl = (path: string) => `${supabaseUrl}/storage/v1/object/public/media/${path}`;

/** A production build tried out on this computer runs over plain http, where browsers drop "secure" cookies. */
const runsOnLocalHttp = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(process.env.NEXT_PUBLIC_DRIVER_URL ?? "");

export const sessionCookieOptions = {
  // Its own name, so a staff or customer session from another Kalai site never signs someone in here.
  // On localhost every port shares cookies; on the live site the subdomains are separate anyway.
  name: "kalai-driver-auth",
  // The browser never needs to read the session, so scripts cannot either.
  httpOnly: true,
  // Always secure on the live site (https). Only a local http address, or ALLOW_HTTP_COOKIES, turns it off.
  secure: process.env.NODE_ENV === "production" && !runsOnLocalHttp && !process.env.ALLOW_HTTP_COOKIES,
  sameSite: "lax" as const,
  path: "/",
};
