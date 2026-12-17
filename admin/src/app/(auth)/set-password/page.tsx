import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { setPassword } from "@/actions/auth";
import { Form, PasswordInput } from "@/components/Form";
import { getAccount } from "@/lib/access";

export default async function SetPasswordPage() {
  if (!(await getAccount())) redirect("/login?error=LINK_EXPIRED");
  const t = await getTranslations("auth");
  return (
    <>
      <h1 className="title mb-6 text-2xl">{t("setPassword")}</h1>
      <Form action={setPassword} submit={t("savePassword")} className="grid gap-4">
        <PasswordInput label={t("newPassword")} name="password" autoComplete="new-password" hint={t("passwordHint")} />
        <PasswordInput label={t("confirm")} name="confirm" autoComplete="new-password" />
      </Form>
    </>
  );
}
