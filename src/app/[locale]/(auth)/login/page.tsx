import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { LoginForm } from "@/components/account/AuthForms";
import { AuthHeading } from "@/components/account/AuthHeading";
import { redirect } from "@/i18n/navigation";
import { getAccount, safePath } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.login");
  return { title: t("title"), description: t("text"), robots: { index: false } };
}

export default async function LoginPage({ searchParams }: PageProps<"/[locale]/login">) {
  const t = await getTranslations("auth.login");
  const { next, error } = await searchParams;
  const target = safePath(next);
  // A disabled account stays here to read the message instead of bouncing between pages.
  if ((await getAccount())?.profile.status === "active") redirect({ href: target, locale: await getLocale() });
  return (
    <>
      <AuthHeading title={t("title")} text={t("text")} />
      <LoginForm next={target} error={typeof error === "string" ? error : undefined} />
    </>
  );
}
