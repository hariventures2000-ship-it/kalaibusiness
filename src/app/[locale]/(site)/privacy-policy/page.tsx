import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/LegalPage";
import type { Locale } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/privacy-policy">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale });
  return pageMetadata(locale, t("legal.privacyTitle"), t("meta.privacyDescription"), "/privacy-policy");
}

export default function PrivacyPolicyPage() {
  return <LegalPage document="privacy" />;
}
