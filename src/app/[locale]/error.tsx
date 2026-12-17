"use client";

import { useTranslations } from "next-intl";
import { buttonClass } from "@/components/ui/Button";

export default function ErrorPage() {
  const t = useTranslations("errorPage");
  return (
    <div className="container-page grid min-h-[80svh] content-center pt-32 pb-20">
      <h1 className="section-title">{t("title")}</h1>
      <p className="mt-4 max-w-[48ch] text-lg text-muted">{t("text")}</p>
      <div className="mt-8">
        <button type="button" onClick={() => window.location.reload()} className={buttonClass()}>
          {t("reload")}
        </button>
      </div>
    </div>
  );
}
