import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ResetForm } from "@/components/account/AuthForms";
import { AuthHeading } from "@/components/account/AuthHeading";
import { redirect } from "@/i18n/navigation";
import { isRecentSession } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.reset");
  return { title: t("title"), robots: { index: false } };
}

export default async function ResetPasswordPage() {
  const t = await getTranslations("auth.reset");
  if (isSupabaseConfigured && !(await isRecentSession())) {
    redirect({ href: { pathname: "/login", query: { error: "LINK_EXPIRED" } }, locale: await getLocale() });
  }
  return (
    <>
      <AuthHeading title={t("title")} text={t("text")} />
      <ResetForm />
    </>
  );
}
