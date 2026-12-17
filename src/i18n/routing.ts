import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["en", "ta"],
  defaultLocale: "en",
  localePrefix: "always",
  // Remembers the visitor's choice for a year.
  localeCookie: { maxAge: 60 * 60 * 24 * 365, sameSite: "lax" },
});

export type Locale = (typeof routing.locales)[number];

export const localeNames: Record<Locale, string> = { en: "English", ta: "தமிழ்" };
