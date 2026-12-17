import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { markNotificationsRead } from "@/actions/account";
import { Empty, PageTitle, Panel } from "@/components/account/Panel";
import { SubmitButton } from "@/components/ui/Form";
import { SiteLink } from "@/components/ui/SiteLink";
import { requireAccount } from "@/lib/auth";
import { getNotifications } from "@/lib/customer";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("dashboard.nav"))("notifications") };
}

export default async function NotificationsPage() {
  const { profile } = await requireAccount("/dashboard/notifications");
  const t = await getTranslations("dashboard");
  const common = await getTranslations("common");
  const format = await getFormatter();
  const notifications = await getNotifications(profile.id);
  const hasUnread = notifications.some((item) => !item.read_at);

  return (
    <>
      <PageTitle
        title={t("nav.notifications")}
        action={hasUnread && (
          <form action={markNotificationsRead}>
            <SubmitButton working={common("saving")} variant="glass" className="!min-h-11 !px-5 !py-2">{t("markRead")}</SubmitButton>
          </form>
        )}
      />
      <Panel>
        {notifications.length === 0 ? <Empty>{t("notificationsEmpty")}</Empty> : (
          <ul className="divide-y divide-line">
            {notifications.map(({ id, type, data, read_at, created_at }) => {
              const key = `notificationTypes.${type}`;
              const message = t.has(key) ? t(key, { reference: data.reference ?? "", subject: data.subject ?? "" }) : t("notificationTypes.other");
              const href = data.reference ? `/dashboard/travels/${data.reference}` : type === "enquiry_responded" ? "/dashboard/help" : null;
              return (
                <li key={id} className="flex items-start gap-4 py-4 first:pt-0 last:pb-0">
                  <span aria-hidden="true" className={`mt-2 size-2.5 shrink-0 rounded-full ${read_at ? "bg-white/20" : "bg-cyan"}`} />
                  <div className="min-w-0">
                    <p className={`break-words ${read_at ? "text-muted" : "font-medium"}`}>
                      {!read_at && <span className="sr-only">{t("new")}: </span>}
                      {href ? <SiteLink href={href} className="underline-offset-4 hover:underline">{message}</SiteLink> : message}
                    </p>
                    <p className="mt-0.5 text-[0.95rem] text-muted">
                      <time dateTime={created_at}>{format.dateTime(new Date(created_at), { dateStyle: "medium", timeStyle: "short" })}</time>
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </>
  );
}
