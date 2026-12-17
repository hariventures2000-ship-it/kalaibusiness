import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Empty, PageTitle, Panel, Pill, Table } from "@/components/ui";
import { getAccount, requireAccess } from "@/lib/access";
import { need } from "@/lib/data";
import { getShow, indiaDay } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

interface Row { id: string; reference: string; contact_name: string; vehicle_name: string; starts_at: string; pickup_location: string; drop_location: string; status: string }

const columns = "id, reference, contact_name, vehicle_name, starts_at, pickup_location, drop_location, status";
const OPEN = ["pending", "confirmed", "vehicle_assigned", "driver_assigned", "trip_started"];

export default async function OverviewPage() {
  // Drivers have no overview; their trips are their home page.
  if ((await getAccount())?.can("driver")) redirect("/trips");
  const account = await requireAccess("staff");
  const t = await getTranslations("overview");
  const nav = await getTranslations("nav");
  const status = await getTranslations("booking.status");
  const show = await getShow();
  const supabase = await createClient();
  const travels = account.can("kalai-travels");

  const count = async (query: PromiseLike<{ count: number | null; error: { message: string } | null }>) => {
    const { count: total, error } = await query;
    if (error) throw new Error(`Database: ${error.message}`);
    return total ?? 0;
  };
  const head = { count: "exact" as const, head: true };
  const today = indiaDay().toISOString();
  const tomorrow = indiaDay(1).toISOString();

  const [enquiries, customers, pending, trips, vehicles, drivers, waiting, upcoming] = await Promise.all([
    count(supabase.from("customer_enquiries").select("id", head).eq("status", "new")),
    count(supabase.from("user_roles").select("user_id", head).eq("role", "CUSTOMER")),
    travels ? count(supabase.from("bookings").select("id", head).eq("status", "pending")) : 0,
    travels ? count(supabase.from("bookings").select("id", head).gte("starts_at", today).lt("starts_at", tomorrow).in("status", OPEN)) : 0,
    travels ? count(supabase.from("vehicles").select("id", head).eq("status", "active")) : 0,
    travels ? count(supabase.from("drivers").select("id", head).eq("is_active", true)) : 0,
    travels ? supabase.from("bookings").select(columns).eq("status", "pending").order("created_at").limit(6).then(need) : [],
    travels ? supabase.from("bookings").select(columns).gte("starts_at", today).in("status", OPEN.slice(1)).order("starts_at").limit(6).then(need) : [],
  ]);

  const cards = [
    ...(travels ? [
      { label: t("pending"), value: pending, href: "/bookings?status=pending" },
      { label: t("today"), value: trips, href: "/bookings?when=today" },
      { label: t("vehicles"), value: vehicles, href: "/vehicles" },
      { label: t("drivers"), value: drivers, href: "/drivers" },
    ] : []),
    { label: t("enquiries"), value: enquiries, href: "/enquiries?status=new" },
    { label: t("customers"), value: customers, href: "/customers" },
  ];

  const list = (rows: Row[]) => (
    <Table head={[t("reference"), t("customer"), t("trip"), t("starts"), t("status")]}>
      {rows.map((row) => (
        <tr key={row.id}>
          <td><Link href={`/bookings/${row.id}`} className="link whitespace-nowrap">{row.reference}</Link></td>
          <td>{row.contact_name}</td>
          <td>{row.pickup_location} → {row.drop_location}<span className="block text-sm text-muted">{row.vehicle_name}</span></td>
          <td className="whitespace-nowrap">{show.time(row.starts_at)}</td>
          <td><Pill status={row.status}>{status(row.status)}</Pill></td>
        </tr>
      ))}
    </Table>
  );

  return (
    <>
      <PageTitle title={nav("overview")} text={t("hello", { name: account.name })} />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
        {cards.map(({ label, value, href }) => (
          <li key={href} className="min-w-0">
            <Link href={href} className="panel flex h-full min-w-0 flex-col justify-between gap-3 p-4 transition-colors hover:border-cyan sm:p-5">
              <span className="text-[0.95rem] wrap-anywhere text-muted lang-ta:text-sm">{label}</span>
              <span className="title text-3xl">{show.count(value)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {travels && (
        <div className="mt-6 grid gap-6">
          <Panel title={t("waiting")}>{waiting.length ? list(waiting as Row[]) : <Empty>{t("waitingEmpty")}</Empty>}</Panel>
          <Panel title={t("upcoming")}>{upcoming.length ? list(upcoming as Row[]) : <Empty>{t("upcomingEmpty")}</Empty>}</Panel>
        </div>
      )}
      {account.businesses.length === 0 && <p className="mt-6 text-muted">{t("noBusinesses")}</p>}
    </>
  );
}
