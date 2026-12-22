import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { markNotificationsRead } from "@/actions/account";
import { PageTitle, Panel } from "@/components/account/Panel";
import { FilterTabs, NotificationList } from "@/components/account/Widgets";
import { SubmitButton } from "@/components/ui/Form";
import { requireAccount } from "@/lib/auth";
import { countUnread, getNotifications } from "@/lib/customer";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("dashboard.nav"))("notifications") };
}

export default async function NotificationsPage({ searchParams }: PageProps<"/[locale]/dashboard/notifications">) {
  const { profile } = await requireAccount("/dashboard/notifications");
  const t = await getTranslations("dashboard");
  const common = await getTranslations("common");
  const unreadOnly = (await searchParams).group === "unread";
  const [notifications, unread] = await Promise.all([getNotifications(profile.id, { unreadOnly, limit: 100 }), countUnread(profile.id)]);

  return (
    <>
      <PageTitle
        title={t("nav.notifications")}
        text={t("notificationsText")}
        action={unread > 0 && (
          <form action={markNotificationsRead}>
            <SubmitButton working={common("saving")} variant="glass" className="!min-h-11 !px-5 !py-2">{t("markRead")}</SubmitButton>
          </form>
        )}
      />
      <Panel>
        <div className="mb-5">
          <FilterTabs
            label={t("bookings.filters")}
            current={unreadOnly ? "unread" : "all"}
            path="/dashboard/notifications"
            options={[{ value: "all", label: t("bookings.groups.all") }, { value: "unread", label: t("unread"), count: unread }]}
          />
        </div>
        <NotificationList items={notifications} empty={unreadOnly ? t("noUnread") : t("notificationsEmpty")} />
      </Panel>
    </>
  );
}
