import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CreatedBy } from "@/components/CreatedBy";
import { Logo } from "@/components/Logo";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function AuthLayout({ children }: { children: ReactNode }) {
  const t = useTranslations("common");
  const errors = useTranslations("errors");
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-5xl content-center gap-8 px-4 py-10 lg:grid-cols-[1fr_27rem] lg:items-center lg:gap-16">
      <div className="max-lg:mx-auto max-lg:w-full max-lg:max-w-[27rem]">
        <div className="flex flex-wrap items-center justify-between gap-4 lg:grid lg:justify-items-start lg:gap-10">
          <Logo label={t("portal")} />
          <p className="title hidden text-[2.6rem] text-balance lg:block lang-ta:text-[2rem]">{t("portalHeadline")}</p>
          <div className="flex items-center gap-2"><ThemeToggle /><LanguageSwitch /></div>
        </div>
      </div>
      <div className="mx-auto w-full max-w-[27rem] rounded-3xl border border-violet/35 bg-linear-to-b from-[#231b52] to-panel p-6 shadow-[0_30px_80px_-30px_rgb(109_59_230/0.7)] sm:p-9">
        {isSupabaseConfigured ? children : <p>{errors("NOT_CONFIGURED")}</p>}
      </div>
      <CreatedBy label={t("createdBy")} className="justify-center text-muted lg:col-span-full" />
    </main>
  );
}
