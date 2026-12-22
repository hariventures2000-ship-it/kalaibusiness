import { getTranslations } from "next-intl/server";
import { setPassword } from "@/actions/auth";
import { updatePhone } from "@/actions/trips";
import { Details, PageTitle, Panel } from "@/components/ui";
import { Form, Input, PasswordInput } from "@/components/Form";
import { requireDriver } from "@/lib/access";
import { getShow } from "@/lib/show";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("profile") };
}

/** What the office holds about the driver. Only the phone and password can be changed here. */
export default async function ProfilePage() {
  const account = await requireDriver();
  const { driver } = account;
  const t = await getTranslations("pages.profile");
  const auth = await getTranslations("auth");
  const status = await getTranslations("account.status");
  const show = await getShow();
  return (
    <>
      <PageTitle title={driver.full_name} text={account.email} />
      <div className="grid max-w-3xl gap-6">
        <Panel title={t("details")}>
          <Details rows={[
            [t("status"), status(driver.status)],
            [t("code"), driver.employee_code],
            [t("experience"), driver.experience_years != null && t("years", { count: driver.experience_years })],
            [t("dob"), driver.date_of_birth && show.date(driver.date_of_birth)],
            [t("address"), driver.address],
            [t("emergency"), [driver.emergency_contact_name, driver.emergency_contact_phone].filter(Boolean).join(" · ")],
            [t("verified"), driver.verified_at && show.date(driver.verified_at)],
            [t("joined"), show.date(driver.created_at)],
          ]} />
          <p className="mt-4 text-sm text-muted">{t("askOffice")}</p>
        </Panel>
        <Panel title={t("phone")}>
          <Form action={updatePhone} submit={t("savePhone")} success={t("phoneSaved")}>
            <Input label={auth("phone")} name="phone" type="tel" autoComplete="tel" maxLength={24} defaultValue={driver.phone || account.phone || ""} required />
          </Form>
        </Panel>
        <Panel title={auth("password")}>
          <Form action={setPassword} submit={auth("savePassword")} success={t("passwordSaved")}>
            <div className="col-span-full sm:max-w-[calc(50%-0.5rem)]"><PasswordInput label={auth("currentPassword")} name="current" autoComplete="current-password" /></div>
            <PasswordInput label={auth("newPassword")} name="password" autoComplete="new-password" hint={auth("passwordHint")} />
            <PasswordInput label={auth("confirm")} name="confirm" autoComplete="new-password" />
          </Form>
        </Panel>
      </div>
    </>
  );
}
