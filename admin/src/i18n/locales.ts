export const LOCALE_COOKIE = "NEXT_LOCALE";
export const localeNames = { en: "English", ta: "தமிழ்" } as const;
export type Locale = keyof typeof localeNames;
export const locales = Object.keys(localeNames) as Locale[];
export const toLocale = (value: unknown): Locale => (value === "ta" ? "ta" : "en");
