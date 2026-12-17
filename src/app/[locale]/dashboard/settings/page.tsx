import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { PageTitle, Panel } from "@/components/account/Panel";
import { PasswordForm, PhotoForm, ProfileForm } from "@/components/account/SettingsForms";
import { requireAccount } from "@/lib/auth";
import { getAvatarUrl } from "@/lib/customer";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("dashboard.nav"))("settings") };
}

export default async function SettingsPage() {
  const { profile } = await requireAccount("/dashboard/settings");
  const t = await getTranslations("dashboard");
  const format = await getFormatter();
  const initial = (profile.full_name || profile.email || "?").slice(0, 1).toUpperCase();
  return (
    <>
      <PageTitle title={t("nav.settings")} text={t("settings.since", { date: format.dateTime(new Date(profile.created_at), { dateStyle: "long" }) })} />
      <div className="grid gap-6">
        <Panel title={t("settings.photo")}>
          <PhotoForm url={(await getAvatarUrl(profile.avatar_path)) ?? profile.avatar_url ?? null} canRemove={Boolean(profile.avatar_path)} initials={initial} />
        </Panel>
        <Panel title={t("settings.profile")}>
          <ProfileForm name={profile.full_name} phone={profile.phone ?? ""} email={profile.email ?? ""} />
        </Panel>
        <Panel title={t("settings.password")}>
          <p className="-mt-3 mb-5 text-muted">{t("settings.passwordText")}</p>
          <PasswordForm />
        </Panel>
      </div>
    </>
  );
}
