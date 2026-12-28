import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { InfoPage } from "@/components/eco/InfoPage";
import type { Locale } from "@/i18n/routing";
import { getStoreSettings } from "@/lib/eco/catalog";
import { storePath } from "@/lib/eco/types";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates/shipping-policy">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "eco.pages.shipping" });
  return pageMetadata(locale, t("title"), t("intro"), storePath("/shipping-policy"));
}

/** Written from the store's real settings, so the policy always matches checkout. */
export default async function ShippingPolicyPage() {
  const [t, settings, format] = await Promise.all([getTranslations("eco.pages.shipping"), getStoreSettings(), getFormatter()]);
  const money = (value: number) => format.number(value, { style: "currency", currency: "INR", maximumFractionDigits: 2 });
  return (
    <InfoPage eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")}>
      <h2 className="eco-display text-[var(--eco-forest)]">{t("chargesTitle")}</h2>
      <p>{settings.shipping_charge > 0 ? t("charge", { amount: money(settings.shipping_charge) }) : t("noCharge")}</p>
      {settings.free_shipping_threshold !== null && <p>{t("free", { amount: money(settings.free_shipping_threshold) })}</p>}
      <p>{t("pincodeCharge")}</p>
      <h2 className="eco-display text-[var(--eco-forest)]">{t("areasTitle")}</h2>
      <p>{settings.restrict_pincodes ? t("restricted") : t("everywhere")}</p>
      <h2 className="eco-display text-[var(--eco-forest)]">{t("timeTitle")}</h2>
      <p>{t("time", { days: settings.default_delivery_days })}</p>
      <h2 className="eco-display text-[var(--eco-forest)]">{t("trackingTitle")}</h2>
      <p>{t("tracking")}</p>
      {settings.cod_enabled && (<><h2 className="eco-display text-[var(--eco-forest)]">{t("codTitle")}</h2><p>{settings.cod_max_amount ? t("codLimit", { amount: money(settings.cod_max_amount) }) : t("cod")}</p></>)}
      <p className="mt-6 text-sm text-muted">{t("updated")}</p>
    </InfoPage>
  );
}
