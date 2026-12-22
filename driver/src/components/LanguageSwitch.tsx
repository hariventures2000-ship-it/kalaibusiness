import { useLocale, useTranslations } from "next-intl";
import { setLanguage } from "@/actions/auth";
import { localeNames, locales } from "@/i18n/locales";

export function LanguageSwitch() {
  const t = useTranslations("common");
  const locale = useLocale();
  return (
    <form action={setLanguage}>
      <div role="group" aria-label={t("language")} className="grid grid-cols-2 rounded-full border border-line bg-black/20 p-1">
        {locales.map((item) => (
          <button
            key={item} type="submit" name="locale" value={item} lang={item} aria-pressed={item === locale}
            className={`min-h-9 rounded-full px-3 text-sm font-medium ${item === locale ? "bg-violet-deep" : "text-muted hover:text-white"}`}
          >
            {localeNames[item]}
          </button>
        ))}
      </div>
    </form>
  );
}
