import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ContactSection } from "@/components/ContactSection";
import { LocationMap } from "@/components/LocationMap";
import { PageHeader } from "@/components/PageHeader";
import type { Locale } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/contact">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale });
  return pageMetadata(locale, t("meta.contactTitle"), t("meta.contactDescription"), "/contact");
}

export default function ContactPage() {
  const t = useTranslations("contact");
  return (
    <>
      <PageHeader title={t("title")}>
        <p>{t("text")}</p>
      </PageHeader>
      <ContactSection headless />
      <LocationMap />
    </>
  );
}
