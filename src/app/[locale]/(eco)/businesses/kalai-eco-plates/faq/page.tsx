import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { InfoPage } from "@/components/eco/InfoPage";
import type { Locale } from "@/i18n/routing";
import { getStoreSettings } from "@/lib/eco/catalog";
import { storePath } from "@/lib/eco/types";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates/faq">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "eco.pages.faq" });
  return pageMetadata(locale, t("title"), t("intro"), storePath("/faq"));
}

export default async function FaqPage() {
  const [t, settings, format] = await Promise.all([getTranslations("eco.pages.faq"), getStoreSettings(), getFormatter()]);
  const money = (value: number) => format.number(value, { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  const values = {
    days: settings.default_delivery_days, window: settings.payment_window_minutes, returnDays: settings.return_window_days,
    threshold: settings.free_shipping_threshold !== null ? money(settings.free_shipping_threshold) : "",
  };
  const items = ["order", "variants", "payment", "cod", "shipping", "freeShipping", "track", "cancel", "returns", "bulk", "gst", "account"] as const;
  return (
    <InfoPage eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")}>
      <div className="grid gap-3">
        {items.filter((key) => key !== "freeShipping" || settings.free_shipping_threshold !== null).filter((key) => key !== "cod" || settings.cod_enabled).map((key) => (
          <details key={key} className="group rounded-2xl border border-[var(--line)] p-4 open:bg-[var(--eco-cream)]">
            <summary className="cursor-pointer list-none font-semibold marker:hidden">{t(`q.${key}`)}</summary>
            <p className="mt-2 text-muted">{t(`a.${key}`, values)}</p>
          </details>
        ))}
      </div>
    </InfoPage>
  );
}
