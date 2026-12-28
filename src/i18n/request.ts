import { hasLocale, type AbstractIntlMessages } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { routing } from "./routing";

/** Tamil text that is not translated yet falls back to English instead of showing a key. */
function withFallback(main: AbstractIntlMessages, fallback: AbstractIntlMessages): AbstractIntlMessages {
  const out: AbstractIntlMessages = { ...fallback };
  for (const [key, value] of Object.entries(main)) {
    const base = fallback[key];
    out[key] = value && typeof value === "object" && !Array.isArray(value) && base && typeof base === "object" && !Array.isArray(base)
      ? withFallback(value as AbstractIntlMessages, base as AbstractIntlMessages)
      : value;
  }
  return out;
}

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const messages = (await import(`../../messages/${locale}.json`)).default;
  return {
    locale,
    messages: locale === routing.defaultLocale ? messages : withFallback(messages as AbstractIntlMessages, (await import("../../messages/en.json")).default as unknown as AbstractIntlMessages),
    timeZone: "Asia/Kolkata",
  };
});
