import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoPage } from "@/components/eco/InfoPage";
import type { Locale } from "@/i18n/routing";
import { getStoreSettings } from "@/lib/eco/catalog";
import { storePath } from "@/lib/eco/types";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates/returns">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "eco.pages.returns" });
  return pageMetadata(locale, t("title"), t("intro"), storePath("/returns"));
}

export default async function ReturnsPage() {
  const [t, settings] = await Promise.all([getTranslations("eco.pages.returns"), getStoreSettings()]);
  return (
    <InfoPage eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")}>
      <h2 className="eco-display text-[var(--eco-forest)]">{t("cancelTitle")}</h2>
      <ul>{(["a", "b", "c"] as const).map((key) => <li key={key}>{t(`cancel.${key}`)}</li>)}</ul>
      <h2 className="eco-display text-[var(--eco-forest)]">{t("returnTitle")}</h2>
      <p>{settings.return_window_days > 0 ? t("returnWindow", { days: settings.return_window_days }) : t("noReturns")}</p>
      <ul>{(["a", "b", "c"] as const).map((key) => <li key={key}>{t(`conditions.${key}`)}</li>)}</ul>
      <h2 className="eco-display text-[var(--eco-forest)]">{t("refundTitle")}</h2>
      <p>{t("refund")}</p>
      <p>{t("refundCod")}</p>
      <h2 className="eco-display text-[var(--eco-forest)]">{t("helpTitle")}</h2>
      <p>{t("help")}</p>
    </InfoPage>
  );
}
