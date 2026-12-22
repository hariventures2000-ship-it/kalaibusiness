import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Empty, PageTitle, Panel, Pill, Table } from "@/components/ui";
import { requireDriver } from "@/lib/access";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";
import { getTrips, sortTrips } from "@/lib/trips";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("history") };
}

/** Completed trips, and trips the driver handed back with their reason. */
export default async function HistoryPage() {
  const account = await requireDriver();
  const t = await getTranslations("pages.history");
  const trip = await getTranslations("trip");
  const status = await getTranslations("status");
  const show = await getShow();
  const supabase = await createClient();
  const [trips, { data: declines }] = await Promise.all([
    getTrips(),
    supabase.from("assignment_declines").select("id, reason, created_at").order("created_at", { ascending: false }).limit(50),
  ]);
  const { completed } = sortTrips(trips);
  const distance = completed.reduce((sum, item) => sum + Number(item.distance_km ?? 0), 0);

  return (
    <>
      <PageTitle title={t("title")} text={t("summary", { count: completed.length, km: show.count(Math.round(distance)) })} />
      <Panel title={t("completed")} className="mb-6">
        {completed.length === 0 ? <Empty>{account.canOperate ? t("emptyCompleted") : t("inactive")}</Empty> : (
          <Table head={[t("date"), t("reference"), t("route"), t("status")]}>
            {completed.map((item) => (
              <tr key={item.id}>
                <td className="whitespace-nowrap">{show.time(item.starts_at)}</td>
                <td><Link href={`/trips/${item.id}`} className="link font-mono">{item.reference}</Link></td>
                <td>{item.pickup_location} → {item.drop_location}<span className="block text-sm text-muted">{trip(`types.${item.trip_type}`)}</span></td>
                <td><Pill status={item.status}>{status(item.status)}</Pill></td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <Panel title={t("declined")}>
        {(declines ?? []).length === 0 ? <Empty>{t("emptyDeclined")}</Empty> : (
          <ul className="divide-y divide-line">
            {(declines ?? []).map((item) => (
              <li key={item.id} className="py-3">
                <span className="text-sm text-muted">{show.time(item.created_at)}</span>
                <p>{item.reason}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
