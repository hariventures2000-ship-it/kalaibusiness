import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { PageTitle, Panel } from "@/components/account/Panel";
import { PhotoForm, ProfileForm } from "@/components/account/SettingsForms";
import { requireAccount } from "@/lib/auth";
import { getAvatarUrl } from "@/lib/customer";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("dashboard.nav"))("profile") };
}

export default async function ProfilePage() {
  const { profile } = await requireAccount("/dashboard/profile");
  const t = await getTranslations("dashboard");
  const format = await getFormatter();
  const initial = (profile.full_name || profile.email || "?").slice(0, 1).toUpperCase();
  return (
    <>
      <PageTitle title={t("nav.profile")} text={t("settings.since", { date: format.dateTime(new Date(profile.created_at), { dateStyle: "long" }) })} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)]">
        <Panel title={t("settings.photo")}>
          <PhotoForm url={(await getAvatarUrl(profile.avatar_path)) ?? profile.avatar_url ?? null} canRemove={Boolean(profile.avatar_path)} initials={initial} />
        </Panel>
        <Panel title={t("settings.profile")}>
          <ProfileForm name={profile.full_name} phone={profile.phone ?? ""} email={profile.email ?? ""} address={profile.address ?? ""} />
        </Panel>
      </div>
    </>
  );
}
