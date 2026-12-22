import { getTranslations } from "next-intl/server";
import { markAllRead } from "@/actions/trips";
import { ActionButton } from "@/components/Form";
import { Empty, PageTitle, Panel } from "@/components/ui";
import { requireDriver } from "@/lib/access";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("notifications") };
}

/** Messages in this portal. Phone push messages are not set up, so nothing claims to send them. */
export default async function NotificationsPage() {
  const account = await requireDriver();
  const t = await getTranslations("notifications");
  const show = await getShow();
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("id, type, data, read_at, created_at")
    .eq("user_id", account.id).order("created_at", { ascending: false }).limit(100);
  const items = data ?? [];
  return (
    <>
      <PageTitle title={t("title")} text={t("text")}
        action={items.some((item) => !item.read_at) ? <ActionButton action={markAllRead} label={t("markAll")} /> : undefined} />
      <Panel>
        {items.length === 0 ? <Empty>{t("empty")}</Empty> : (
          <ul className="divide-y divide-line">
            {items.map((item) => {
              const reference = (item.data as { reference?: string } | null)?.reference ?? "";
              return (
                <li key={item.id} className="flex gap-3 py-3">
                  <span aria-hidden="true" className={`mt-2 size-2 shrink-0 rounded-full ${item.read_at ? "bg-transparent" : "bg-cyan"}`} />
                  <div>
                    <p className={item.read_at ? "text-muted" : ""}>{t.has(`types.${item.type}`) ? t(`types.${item.type}`, { reference }) : t("types.other")}</p>
                    <span className="text-sm text-muted">{show.time(item.created_at)}{!item.read_at && <span className="sr-only"> · {t("unread")}</span>}</span>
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
