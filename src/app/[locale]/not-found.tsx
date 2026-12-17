import { useTranslations } from "next-intl";
import { PageHeader } from "@/components/PageHeader";
import { ButtonLink } from "@/components/ui/Button";

export default function NotFound() {
  const t = useTranslations();
  return (
    <>
      <title>{`${t("notFound.title")} | Kalai Agency`}</title>
      <PageHeader title={t("notFound.title")}>
        <p>{t("notFound.text")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink href="/">{t("notFound.home")}</ButtonLink>
          <ButtonLink href="/contact" variant="glass">{t("common.contactUs")}</ButtonLink>
        </div>
      </PageHeader>
    </>
  );
}
