"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { localeNames, routing, type Locale } from "@/i18n/routing";

const shortNames: Record<Locale, string> = { en: "EN", ta: "தமிழ்" };

/** Changes the language and stays on the same page. The choice is remembered in a cookie. */
export function LanguageSwitch({ compact = false, onSwitch }: { compact?: boolean; onSwitch?: () => void }) {
  const t = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, startTransition] = useTransition();

  function choose(next: Locale) {
    if (next === locale) return;
    const query = search.toString();
    const href = `${pathname}${query ? `?${query}` : ""}${window.location.hash}`;
    startTransition(() => router.replace(href, { locale: next, scroll: false }));
    onSwitch?.();
  }

  if (compact) {
    return (
      <div role="group" aria-label={t("language")} className="flex items-center rounded-full border border-white/15 bg-black/20 p-0.5">
        {routing.locales.map((item) => (
          <button
            key={item}
            type="button"
            lang={item}
            disabled={pending}
            aria-pressed={item === locale}
            onClick={() => choose(item)}
            className={`min-h-9 min-w-9 rounded-full px-2 text-[0.8rem] xl:px-2.5 font-medium transition-colors duration-300 ${
              item === locale ? "bg-violet-deep text-white" : "text-[#bcc1da] hover:text-white"
            }`}
          >
            <span aria-hidden="true">{shortNames[item]}</span>
            <span className="sr-only">{localeNames[item]}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div role="group" aria-label={t("language")} className="relative grid grid-cols-2 rounded-full border border-line bg-black/20 p-1">
      <span
        aria-hidden="true"
        className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-violet-deep transition-transform duration-500 ease-out-soft ${
          locale === "ta" ? "translate-x-full" : ""
        }`}
      />
      {routing.locales.map((item) => (
        <button
          key={item}
          type="button"
          lang={item}
          disabled={pending}
          aria-pressed={item === locale}
          onClick={() => choose(item)}
          className="relative min-h-10 rounded-full px-4 text-sm font-medium text-white"
        >
          {localeNames[item]}
        </button>
      ))}
    </div>
  );
}
