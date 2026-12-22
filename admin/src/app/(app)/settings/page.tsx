import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { saveBookingRules } from "@/actions/settings";
import { Checkbox, Form, Input, Select } from "@/components/Form";
import { PageTitle, Panel } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { need } from "@/lib/data";
import { isRazorpayConfigured } from "@/lib/razorpay";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("settings") };
}

export default async function SettingsPage() {
  await requireOwner();
  const t = await getTranslations("settings");
  const nav = await getTranslations("nav");
  const common = await getTranslations("common");
  const booking = await getTranslations("booking");
  const supabase = await createClient();
  const settings = need(await supabase.from("company_settings").select("*").single()) as Record<string, string | number | boolean | null>;
  const text = (name: string) => String(settings[name] ?? "");
  return (
    <>
      <PageTitle title={nav("settings")} text={t("settingsIntro")} />
      <div className="grid gap-6">
        <Panel title={t("rules")}>
          <p className="mb-5 text-muted">{t("rulesText")}</p>
          <Form action={saveBookingRules} submit={common("save")}>
            <fieldset className="col-span-full">
              <legend className="mb-1 font-medium">{t("tripTypes")}</legend>
              <p className="mb-2 text-sm text-muted">{t("tripTypesHint")}</p>
              <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
                {["one_way", "round_trip", "local_rental", "outstation", "multi_day", "airport"].map((type) => (
                  <Checkbox key={type} label={booking(`tripTypes.${type}`)} name="trip_types" value={type}
                    defaultChecked={!(Array.isArray(settings.disabled_trip_types) ? (settings.disabled_trip_types as unknown as string[]) : []).includes(type)} />
                ))}
              </div>
            </fieldset>
            <Input label={t("notice")} name="minimum_notice_hours" inputMode="numeric" hint={t("noticeHint")} defaultValue={text("minimum_notice_hours")} />
            <Input label={t("cutoff")} name="cancellation_cutoff_hours" inputMode="numeric" hint={t("cutoffHint")} defaultValue={text("cancellation_cutoff_hours")} />
            <Checkbox label={t("cash")} name="cash_payment_enabled" hint={t("cashHint")} defaultChecked={settings.cash_payment_enabled === true} />
            <Checkbox
              label={t("online")}
              name="online_payment_enabled"
              hint={isRazorpayConfigured ? t("onlineHint") : t("onlineMissing")}
              defaultChecked={settings.online_payment_enabled === true}
            />
            <Checkbox label={t("airport")} name="airport_transfers_enabled" hint={t("airportHint")} defaultChecked={settings.airport_transfers_enabled === true} />
            <Select label={t("paymentPolicy")} name="payment_policy" defaultValue={text("payment_policy") || "full"} hint={t("paymentPolicyHint")}
              options={["full", "advance", "after_confirmation"].map((value) => ({ value, label: t(`policies.${value}`) }))} />
            <Input label={t("advancePercent")} name="advance_percent" inputMode="decimal" hint={t("advancePercentHint")} defaultValue={text("advance_percent") || "25"} />
            <Input label={t("locationInterval")} name="location_interval_seconds" inputMode="numeric" hint={t("locationIntervalHint")} defaultValue={text("location_interval_seconds") || "10"} />
          </Form>
        </Panel>
        <p className="text-muted">{t("elsewhere")} <Link href="/pricing" className="link">{nav("pricing")}</Link> · <Link href="/website" className="link">{nav("website")}</Link> · <Link href="/integrations" className="link">{nav("integrations")}</Link></p>
      </div>
    </>
  );
}
