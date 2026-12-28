import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { DashboardShell } from "@/components/account/DashboardShell";
import { ButtonLink } from "@/components/ui/Button";
import { clientMessages } from "@/i18n/client-messages";
import { requireAccount, safePath } from "@/lib/auth";
import { countUnread, getAvatarUrl } from "@/lib/customer";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard");
  return { title: { default: t("title"), template: "%s | Kalai Agency" }, robots: { index: false } };
}

const adminUrl = (process.env.NEXT_PUBLIC_ADMIN_URL || "").replace(/\/$/, "") || null;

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
  const { profile, role } = await requireAccount(safePath((await headers()).get("x-path")));
  const [unread, photo] = await Promise.all([countUnread(profile.id), getAvatarUrl(profile.avatar_path)]);
  const person = {
    name: profile.full_name,
    email: profile.email ?? "",
    photo: photo ?? profile.avatar_url,
    initials: (profile.full_name || profile.email || "?").trim().slice(0, 1).toUpperCase(),
    adminUrl: role === "SUPER_ADMIN" ? adminUrl : null,
  };
  return (
    <NextIntlClientProvider messages={clientMessages(await getMessages(), ["auth", "dashboard", "booking", "travel", "eco"])}>
      <DashboardShell person={person} unread={unread}>
        {children}
      </DashboardShell>
    </NextIntlClientProvider>
  );
}
