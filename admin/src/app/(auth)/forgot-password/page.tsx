import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { requestReset } from "@/actions/auth";
import { Form, Input } from "@/components/Form";

export default async function ForgotPage() {
  const t = await getTranslations("auth");
  return (
    <>
      <h1 className="title mb-6 text-2xl">{t("forgot")}</h1>
      <Form action={requestReset} submit={t("sendLink")} success={t("linkSent")} className="grid gap-4">
        <Input label={t("email")} name="email" type="email" autoComplete="username" required />
      </Form>
      <p className="mt-6"><Link href="/login" className="link">{t("signIn")}</Link></p>
    </>
  );
}
