import type { AbstractIntlMessages } from "next-intl";
import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { LOCALE_COOKIE, toLocale } from "./locales";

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

/** The admin site has no language in its addresses; the choice is kept in a cookie. */
export default getRequestConfig(async () => {
  const locale = toLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  const messages = (await import(`../../messages/${locale}.json`)).default;
  return {
    locale,
    messages: locale === "en" ? messages : withFallback(messages as AbstractIntlMessages, (await import("../../messages/en.json")).default as unknown as AbstractIntlMessages),
    timeZone: "Asia/Kolkata",
  };
});
