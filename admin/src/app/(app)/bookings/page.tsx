import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Empty, Filters, Pages, PageTitle, Panel, Pill, Search, Table } from "@/components/ui";
import { requireAccess } from "@/lib/access";
import { cleanSearch, oneOf, PAGE_SIZE, pageOf } from "@/lib/data";
import { getShow, indiaDay } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

const statuses = ["pending", "confirmed", "vehicle_assigned", "driver_assigned", "trip_started", "trip_completed", "cancelled", "rejected"] as const;

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("bookings") };
}

export default async function BookingsPage({ searchParams }: PageProps<"/bookings">) {
  await requireAccess("kalai-travels");
  const params = await searchParams;
  const status = oneOf(params.status, statuses);
  const when = oneOf(params.when, ["today"] as const);
  const q = cleanSearch(params.q);
  const page = pageOf(params.page);
  const t = await getTranslations("booking");
  const nav = await getTranslations("nav");
  const show = await getShow();
  const supabase = await createClient();

  let query = supabase
    .from("bookings").select("id, reference, contact_name, contact_phone, vehicle_name, pickup_location, drop_location, starts_at, estimated_total, final_fare, status", { count: "exact" })
    .order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  if (when) query = query.gte("starts_at", indiaDay().toISOString()).lt("starts_at", indiaDay(1).toISOString());
  if (q) query = query.or(`reference.ilike."%${q}%",contact_name.ilike."%${q}%",contact_phone.ilike."%${q}%"`);
  const { data, count, error } = await query;
  if (error) throw new Error(error.message);

  return (
    <>
      <PageTitle title={nav("bookings")} action={<Search path="/bookings" value={q} keep={{ status }} />} />
      <Filters path="/bookings" param="status" current={status} keep={{ q }} options={statuses.map((value) => ({ value, label: t(`status.${value}`) }))} />
      {when && <p className="mt-4">{t("todayOnly")} <Link href="/bookings" className="link">{t("showAll")}</Link></p>}
      <Panel className="mt-5">
        {data.length === 0 ? <Empty>{t("empty")}</Empty> : (
          <Table head={[t("reference"), t("customer"), t("trip"), t("starts"), t("fare"), t("statusLabel")]}>
            {data.map((row) => (
              <tr key={row.id}>
                <td><Link href={`/bookings/${row.id}`} className="link whitespace-nowrap">{row.reference}</Link></td>
                <td>{row.contact_name}<span className="block text-sm whitespace-nowrap text-muted">{row.contact_phone}</span></td>
                <td>{row.pickup_location} → {row.drop_location}<span className="block text-sm text-muted">{row.vehicle_name}</span></td>
                <td className="whitespace-nowrap">{show.time(row.starts_at)}</td>
                <td className="whitespace-nowrap">{row.final_fare !== null ? show.money(row.final_fare) : row.estimated_total !== null ? `~ ${show.money(row.estimated_total)}` : t("quoteNeeded")}</td>
                <td><Pill status={row.status}>{t(`status.${row.status}`)}</Pill></td>
              </tr>
            ))}
          </Table>
        )}
        <Pages path="/bookings" page={page} total={count ?? 0} size={PAGE_SIZE} keep={{ status, q, when }} />
      </Panel>
    </>
  );
}
