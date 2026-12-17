import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { AccountNav } from "@/components/account/AccountNav";
import { ButtonLink } from "@/components/ui/Button";
import { clientMessages } from "@/i18n/client-messages";
import { requireAccount, safePath } from "@/lib/auth";
import { countUnread } from "@/lib/customer";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard");
  return { title: { default: t("title"), template: "%s | Kalai Agency" }, robots: { index: false } };
}

/** Turns visitors away before anything is sent. Every page inside also checks access itself. */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  if (!isSupabaseConfigured) {
    const t = await getTranslations("auth");
    const common = await getTranslations("common");
    return (
      <div className="container-page grid min-h-svh content-center justify-items-center pt-28 pb-16 text-center">
        <h1 className="section-title">{common("myAccount")}</h1>
        <p className="mt-5 max-w-[52ch] text-lg text-muted">{t("notConfigured")}</p>
        <ButtonLink href="/contact" className="mt-8">{common("contactUs")}</ButtonLink>
      </div>
    );
  }
  const { profile } = await requireAccount(safePath((await headers()).get("x-path")));
  return (
    <NextIntlClientProvider messages={clientMessages(await getMessages(), ["auth", "dashboard", "booking"])}>
      <div className="relative min-h-svh">
        <div aria-hidden="true" className="absolute inset-0 overflow-hidden print:hidden">
          <div className="orb -top-60 right-[-12%] size-[52rem] opacity-30" />
        </div>
        <div className="container-page relative grid grid-cols-[minmax(0,1fr)] items-start gap-6 pt-26 pb-20 lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-10 lg:pt-28 print:block print:p-0">
          <AccountNav unread={await countUnread(profile.id)} />
          <div>{children}</div>
        </div>
      </div>
    </NextIntlClientProvider>
  );
}
