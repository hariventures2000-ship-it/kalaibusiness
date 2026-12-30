// Writes mobile/env/dev.json from the website's .env.local, with PUBLIC values only.
// Usage (from the project root):  node mobile/tool/make_env.mjs
// The service-role key, Razorpay secret and Google Maps server key are never copied.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const env = Object.fromEntries(
  readFileSync(join(root, ".env.local"), "utf8")
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/))
    .filter(Boolean)
    .map(([, k, v]) => [k, v.replace(/^["']|["']$/g, "")]),
);
const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
if (!env.NEXT_PUBLIC_SUPABASE_URL || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and the publishable key must be set in .env.local");
if (key.startsWith("sb_secret_")) throw new Error("The publishable key in .env.local is a SECRET key. Refusing to copy it into an app.");
const site = /^https:\/\//.test(env.NEXT_PUBLIC_SITE_URL ?? "") ? env.NEXT_PUBLIC_SITE_URL : "https://www.kalaibusiness.com";
let previous = {};
try { previous = JSON.parse(readFileSync(join(here, "..", "env", "dev.json"), "utf8")); } catch {}
const out = {
  SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/+$/, ""),
  SUPABASE_PUBLISHABLE_KEY: key,
  SITE_URL: site.replace(/\/+$/, ""),
  AUTH_REDIRECT_SCHEME: "com.kalaibusiness.travels",
  // Public ID of the Google OAuth "Web application" client Supabase's Google provider uses.
  // Read it from Supabase > Authentication > Providers > Google (Client IDs). Not a secret.
  GOOGLE_WEB_CLIENT_ID: env.GOOGLE_WEB_CLIENT_ID || previous.GOOGLE_WEB_CLIENT_ID || "",
  MAP_TILE_URL: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
};
mkdirSync(join(here, "..", "env"), { recursive: true });
writeFileSync(join(here, "..", "env", "dev.json"), JSON.stringify(out, null, 2) + "\n");
console.log("Wrote mobile/env/dev.json (public values only). SITE_URL =", out.SITE_URL);
