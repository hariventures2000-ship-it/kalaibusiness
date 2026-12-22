"use client";

import { useTranslations } from "next-intl";

export default function ErrorPage() {
  const t = useTranslations("common");
  return (
    <main className="mx-auto max-w-lg px-4 py-24 text-center">
      <h1 className="title text-2xl">{t("errorTitle")}</h1>
      <p className="mt-3 text-muted">{t("errorText")}</p>
      <button type="button" onClick={() => window.location.reload()} className="button mt-6">{t("reload")}</button>
    </main>
  );
}
