import { getTranslations } from "next-intl/server";
import { saveSettings, saveSocial } from "@/actions/super";
import { Checkbox, Form, Input } from "@/components/Form";
import { PageTitle, Panel } from "@/components/ui";
import { requireAccess } from "@/lib/access";
import { need } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("settings") };
}

export default async function SettingsPage() {
  await requireAccess("super");
  const t = await getTranslations("settings");
  const nav = await getTranslations("nav");
  const common = await getTranslations("common");
  const supabase = await createClient();
  const [settings, social] = await Promise.all([
    supabase.from("company_settings").select("*").single().then(need) as Promise<Record<string, string | number | boolean | null>>,
    supabase.from("social_links").select("platform, url").then(need),
  ]);
  const text = (name: string) => String(settings[name] ?? "");
  return (
    <>
      <PageTitle title={nav("settings")} text={t("intro")} />
      <div className="grid gap-6">
        <Panel title={t("company")}>
          <Form action={saveSettings} submit={common("save")}>
            <Input label={t("phone")} name="phone" type="tel" maxLength={24} defaultValue={text("phone")} />
            <Input label="WhatsApp" name="whatsapp" type="tel" maxLength={24} hint={t("whatsappHint")} defaultValue={text("whatsapp")} />
            <Input label={t("email")} name="email" type="email" maxLength={254} wide defaultValue={text("email")} />
            <Input label={t("addressEn")} name="address_en" maxLength={300} defaultValue={text("address_en")} />
            <Input label={t("addressTa")} name="address_ta" lang="ta" maxLength={400} defaultValue={text("address_ta")} />
            <Input label={t("latitude")} name="latitude" inputMode="decimal" hint={t("mapHint")} defaultValue={text("latitude")} />
            <Input label={t("longitude")} name="longitude" inputMode="decimal" defaultValue={text("longitude")} />
            <Input label={t("hoursEn")} name="business_hours_en" maxLength={120} defaultValue={text("business_hours_en")} />
            <Input label={t("hoursTa")} name="business_hours_ta" lang="ta" maxLength={160} defaultValue={text("business_hours_ta")} />
            <Input label={t("notice")} name="minimum_notice_hours" inputMode="numeric" hint={t("noticeHint")} defaultValue={text("minimum_notice_hours")} />
            <Input label={t("cutoff")} name="cancellation_cutoff_hours" inputMode="numeric" hint={t("cutoffHint")} defaultValue={text("cancellation_cutoff_hours")} />
            <Checkbox label={t("cash")} name="cash_payment_enabled" hint={t("cashHint")} defaultChecked={settings.cash_payment_enabled === true} />
          </Form>
        </Panel>
        <Panel title={t("social")}>
          <p className="mb-5 text-muted">{t("socialText")}</p>
          <Form action={saveSocial} submit={common("save")}>
            {[["facebook", "Facebook"], ["instagram", "Instagram"], ["linkedin", "LinkedIn"], ["youtube", "YouTube"]].map(([platform, label]) => (
              <Input key={platform} label={label} name={platform} type="url" maxLength={300} placeholder="https://" defaultValue={social.find((item) => item.platform === platform)?.url ?? ""} />
            ))}
          </Form>
        </Panel>
      </div>
    </>
  );
}
