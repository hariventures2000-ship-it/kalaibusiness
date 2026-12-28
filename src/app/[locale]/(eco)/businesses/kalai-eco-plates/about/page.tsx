import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoPage } from "@/components/eco/InfoPage";
import { SiteLink } from "@/components/ui/SiteLink";
import type { Locale } from "@/i18n/routing";
import { storePath } from "@/lib/eco/types";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates/about">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "eco.pages.about" });
  return pageMetadata(locale, t("title"), t("intro"), storePath("/about"));
}

export default async function AboutPage() {
  const t = await getTranslations("eco.pages.about");
  return (
    <InfoPage eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")}>
      <p>{t("p1")}</p>
      <p>{t("p2")}</p>
      <h2 className="eco-display text-[var(--eco-forest)]">{t("promiseTitle")}</h2>
      <ul>{(["a", "b", "c", "d"] as const).map((key) => <li key={key}>{t(`promise.${key}`)}</li>)}</ul>
      <p className="mt-6"><SiteLink href={storePath("/shop")} className="eco-btn eco-btn-primary">{t("cta")}</SiteLink></p>
    </InfoPage>
  );
}
