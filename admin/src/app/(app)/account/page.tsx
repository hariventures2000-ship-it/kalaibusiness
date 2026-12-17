import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { setPassword, updateAccount } from "@/actions/auth";
import { Form, Input, PasswordInput } from "@/components/Form";
import { PageTitle, Panel } from "@/components/ui";
import { getAccount } from "@/lib/access";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("account") };
}

export default async function AccountPage() {
  const account = await getAccount();
  if (!account?.isActive || account.role === "CUSTOMER") redirect("/login");
  const t = await getTranslations("auth");
  const nav = await getTranslations("nav");
  const common = await getTranslations("common");
  return (
    <>
      <PageTitle title={nav("account")} text={account.email} />
      <div className="grid max-w-3xl gap-6">
        <Panel>
          <Form action={updateAccount} submit={common("save")}>
            <Input label={t("name")} name="name" autoComplete="name" maxLength={80} defaultValue={account.name} required />
            <Input label={t("phone")} name="phone" type="tel" autoComplete="tel" maxLength={24} defaultValue={account.phone ?? ""} />
          </Form>
        </Panel>
        <Panel title={t("password")}>
          <Form action={setPassword} submit={t("savePassword")}>
            <div className="col-span-full sm:max-w-[calc(50%-0.5rem)]"><PasswordInput label={t("currentPassword")} name="current" autoComplete="current-password" /></div>
            <PasswordInput label={t("newPassword")} name="password" autoComplete="new-password" hint={t("passwordHint")} />
            <PasswordInput label={t("confirm")} name="confirm" autoComplete="new-password" />
          </Form>
        </Panel>
      </div>
    </>
  );
}
