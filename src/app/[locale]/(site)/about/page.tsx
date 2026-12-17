import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { About } from "@/components/About";
import { Businesses } from "@/components/Businesses";
import { CallToAction } from "@/components/CallToAction";
import { PageHeader } from "@/components/PageHeader";
import { WhyChooseUs } from "@/components/WhyChooseUs";
import type { Locale } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/about">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale });
  return pageMetadata(locale, t("meta.aboutTitle"), t("meta.aboutDescription"), "/about");
}

export default function AboutPage() {
  const t = useTranslations("about");
  return (
    <>
      <PageHeader title={t("title")}>
        <p>{t("pageLead")}</p>
      </PageHeader>
      <About standalone />
      <WhyChooseUs />
      <Businesses divisions />
      <CallToAction />
    </>
  );
}
