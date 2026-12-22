import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTitle, Panel } from "@/components/account/Panel";
import { NotificationPreferencesForm, PasswordForm } from "@/components/account/SettingsForms";
import { SiteLink } from "@/components/ui/SiteLink";
import { requireAccount } from "@/lib/auth";
import { getNotificationPreferences } from "@/lib/customer";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("dashboard.nav"))("settings") };
}

export default async function SettingsPage() {
  const { profile } = await requireAccount("/dashboard/settings");
  const t = await getTranslations("dashboard");
  const preferences = await getNotificationPreferences(profile.id);
  return (
    <>
      <PageTitle
        title={t("nav.settings")}
        text={t("settings.text")}
        action={<SiteLink href="/dashboard/profile" className="text-sm font-semibold text-cyan underline-offset-4 hover:underline">{t("settings.profileLink")}</SiteLink>}
      />
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title={t("settings.notifications")}>
          <p className="-mt-2 mb-5 text-muted">{t("settings.notificationsText")}</p>
          <NotificationPreferencesForm preferences={preferences} />
        </Panel>
        <Panel title={t("settings.password")}>
          <p className="-mt-2 mb-5 text-muted">{t("settings.passwordText")}</p>
          <PasswordForm />
        </Panel>
      </div>
    </>
  );
}
