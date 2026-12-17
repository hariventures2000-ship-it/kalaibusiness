import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { RegisterForm } from "@/components/account/AuthForms";
import { AuthHeading } from "@/components/account/AuthHeading";
import { redirect } from "@/i18n/navigation";
import { getAccount, safePath } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.register");
  return { title: t("title"), description: t("text"), robots: { index: false } };
}

export default async function RegisterPage({ searchParams }: PageProps<"/[locale]/register">) {
  const t = await getTranslations("auth.register");
  const target = safePath((await searchParams).next);
  if ((await getAccount())?.profile.status === "active") redirect({ href: target, locale: await getLocale() });
  return (
    <>
      <AuthHeading title={t("title")} text={t("text")} />
      <RegisterForm next={target} />
    </>
  );
}
