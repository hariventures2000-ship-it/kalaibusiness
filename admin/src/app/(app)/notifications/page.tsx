import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { markAllRead, markRead } from "@/actions/notifications";
import { ActionButton } from "@/components/Form";
import { Empty, Filters, PageTitle, Panel } from "@/components/ui";
import { businessNames, getBusiness, requireOwner } from "@/lib/access";
import { need, oneOf } from "@/lib/data";
import { describeNotice, type Notice } from "@/lib/notices";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("notifications") };
}

/** Bookings, trips, payments, enquiries and quotations, newest first. */
export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const account = await requireOwner();
  const show = oneOf((await searchParams).show, ["unread"] as const);
  const t = await getTranslations("notifications");
  const nav = await getTranslations("nav");
  const format = await getShow();
  const supabase = await createClient();
  let query = supabase.from("notifications").select("id, type, data, read_at, created_at").eq("user_id", account.id).order("created_at", { ascending: false }).limit(100);
  if (show) query = query.is("read_at", null);
  const business = await getBusiness();
  // Booking, payment and trip notifications carry a booking; the rest name their business.
  if (business) query = business === "kalai-travels" ? query.or("data->>booking_id.not.is.null,data->>business.eq.kalai-travels") : query.eq("data->>business", business);
  const rows = need(await query) as Notice[];
  const describe = await describeNotice();
  const unread = rows.some((row) => !row.read_at);

  return (
    <>
      <PageTitle title={nav("notifications")} text={business ? `${businessNames[business]}. ${t("intro")}` : t("intro")} action={unread && <ActionButton action={markAllRead} label={t("markAll")} />} />
      <Filters path="/notifications" param="show" current={show} options={[{ value: "unread", label: t("unread") }]} />
      <Panel className="mt-5">
        {rows.length === 0 ? <Empty>{show ? t("noneUnread") : t("none")}</Empty> : (
          <ul className="divide-y divide-line">
            {rows.map((row) => {
              const { text, href } = describe(row);
              return (
                <li key={row.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3">
                  <p className={`min-w-0 flex-1 ${row.read_at ? "text-muted" : "font-medium"}`}>
                    {!row.read_at && <span className="mr-2 inline-block size-2 rounded-full bg-cyan align-middle" aria-hidden="true" />}
                    {!row.read_at && <span className="sr-only">{t("new")}: </span>}
                    {href ? <Link href={href} className="link">{text}</Link> : text}
                  </p>
                  <span className="flex items-center gap-3">
                    <time dateTime={row.created_at} className="text-sm whitespace-nowrap text-muted">{format.time(row.created_at)}</time>
                    {!row.read_at && <ActionButton action={markRead} fields={{ id: row.id }} label={t("markOne")} />}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </>
  );
}
