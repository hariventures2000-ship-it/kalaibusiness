import { useTranslations } from "next-intl";
import Link from "next/link";

export function Missing() {
  const t = useTranslations("common");
  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center">
      <h1 className="title text-2xl">{t("missingTitle")}</h1>
      <p className="mt-3 text-muted">{t("missingText")}</p>
      <Link href="/" className="button mt-6">{t("home")}</Link>
    </div>
  );
}
