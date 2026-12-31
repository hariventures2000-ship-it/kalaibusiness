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
    <main className="mx-auto grid min-h-dvh w-full max-w-md content-center gap-6 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Logo label={t("portal")} />
        <div className="flex items-center gap-2"><ThemeToggle /><LanguageSwitch /></div>
      </div>
      <div className="panel p-5 sm:p-8">{isSupabaseConfigured ? children : <p>{errors("NOT_CONFIGURED")}</p>}</div>
      <CreatedBy label={t("createdBy")} className="justify-center text-muted lg:col-span-full" />
    </main>
  );
}
