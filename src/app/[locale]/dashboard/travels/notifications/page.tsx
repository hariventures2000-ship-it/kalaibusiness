import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTitle, Panel } from "@/components/account/Panel";
import { MoreLink, NotificationList } from "@/components/account/Widgets";
import { requireAccount } from "@/lib/auth";
import { getNotifications } from "@/lib/customer";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("travel.nav"))("notifications") };
}

export default async function TravelNotificationsPage() {
  const { profile } = await requireAccount("/dashboard/travels/notifications");
  const t = await getTranslations("travel");
  const dashboard = await getTranslations("dashboard");
  const items = await getNotifications(profile.id, { kind: "travel", limit: 100 });
  return (
    <>
      <PageTitle title={t("notifications.title")} text={t("notifications.text")} action={<MoreLink href="/dashboard/settings">{dashboard("settings.notifications")}</MoreLink>} />
      <Panel>
        <NotificationList items={items} empty={t("notifications.empty")} />
      </Panel>
    </>
  );
}
