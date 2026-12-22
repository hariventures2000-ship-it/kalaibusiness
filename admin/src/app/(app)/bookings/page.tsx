import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Empty, Filters, Pages, PageTitle, Panel, Pill, Search, Table } from "@/components/ui";
import { travelsOnly } from "@/components/TravelsOnly";
import { requireOwner } from "@/lib/access";
import { cleanSearch, getVehicleOptions, isUuid, need, oneOf, PAGE_SIZE, pageOf } from "@/lib/data";
import { getShow, indiaDay } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

const statuses = [
  "awaiting_payment", "payment_failed", "pending", "confirmed", "vehicle_assigned", "driver_assigned", "driver_accepted", "driver_en_route",
  "driver_arrived", "trip_started", "trip_completed", "cancellation_requested", "cancelled", "rejected",
] as const;
const paymentStatuses = ["pending", "partially_paid", "paid", "refund_pending", "partially_refunded", "refunded"] as const;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("bookings") };
}

export default async function BookingsPage({ searchParams }: PageProps<"/bookings">) {
  await requireOwner();
  const params = await searchParams;
  const status = oneOf(params.status, statuses);
  const when = oneOf(params.when, ["today"] as const);
  const q = cleanSearch(params.q);
  const page = pageOf(params.page);
  const payment = oneOf(params.payment, paymentStatuses);
  const vehicle = typeof params.vehicle === "string" && isUuid(params.vehicle) ? params.vehicle : undefined;
  const driver = typeof params.driver === "string" && isUuid(params.driver) ? params.driver : undefined;
  const from = typeof params.from === "string" && DAY.test(params.from) ? params.from : undefined;
  const to = typeof params.to === "string" && DAY.test(params.to) ? params.to : undefined;
  const t = await getTranslations("booking");
  const nav = await getTranslations("nav");
  const other = await travelsOnly(nav("bookings"));
  if (other) return other;
  const show = await getShow();
  const supabase = await createClient();
  const [vehicles, drivers, counts, bookable] = await Promise.all([
    getVehicleOptions(),
    supabase.from("drivers").select("id, full_name").order("full_name").then(need),
    supabase.rpc("booking_status_counts"),
    supabase.from("vehicles").select("id, vehicle_pricing!inner(is_active)", { count: "exact", head: true })
      .eq("status", "active").eq("online_booking", true).eq("vehicle_pricing.is_active", true),
  ]);
  const overview = (counts.data ?? { by_status: {}, total: 0, new_today: 0 }) as { by_status: Record<string, number>; total: number; new_today: number };
  const n = (...keys: string[]) => keys.reduce((sum, key) => sum + Number(overview.by_status[key] ?? 0), 0);
  const cards: [string, number, string | undefined][] = [
    [t("cards.total"), Number(overview.total), undefined],
    [t("cards.newToday"), Number(overview.new_today), undefined],
    [t("cards.awaitingConfirmation"), n("pending"), "pending"],
    [t("cards.awaitingPayment"), n("awaiting_payment", "payment_failed"), "awaiting_payment"],
    [t("cards.confirmed"), n("confirmed", "vehicle_assigned"), "confirmed"],
    [t("cards.driverAssigned"), n("driver_assigned", "driver_accepted"), "driver_assigned"],
    [t("cards.active"), n("driver_en_route", "driver_arrived", "trip_started"), "trip_started"],
    [t("cards.completed"), n("trip_completed"), "trip_completed"],
    [t("cards.cancellationRequests"), n("cancellation_requested"), "cancellation_requested"],
    [t("cards.cancelled"), n("cancelled"), "cancelled"],
    [t("cards.rejected"), n("rejected"), "rejected"],
  ];
  const columns = "id, reference, contact_name, contact_phone, vehicle_name, pickup_location, drop_location, starts_at, estimated_total, final_fare, status, payment_status";

  let query = supabase
    .from("bookings").select(driver ? `${columns}, booking_assignments!inner(driver_id)` : columns, { count: "exact" })
    .order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  if (payment) query = query.eq("payment_status", payment);
  if (vehicle) query = query.eq("vehicle_id", vehicle);
  if (driver) query = query.eq("booking_assignments.driver_id", driver).eq("booking_assignments.is_active", true);
  if (from) query = query.gte("starts_at", `${from}T00:00:00+05:30`);
  if (to) query = query.lt("starts_at", new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 86_400_000).toISOString());
  if (when) query = query.gte("starts_at", indiaDay().toISOString()).lt("starts_at", indiaDay(1).toISOString());
  if (q) query = query.or(`reference.ilike."%${q}%",contact_name.ilike."%${q}%",contact_phone.ilike."%${q}%",pickup_location.ilike."%${q}%",drop_location.ilike."%${q}%"`);
  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as { id: string; reference: string; contact_name: string; contact_phone: string; vehicle_name: string; pickup_location: string; drop_location: string; starts_at: string; estimated_total: number | null; final_fare: number | null; status: string; payment_status: string }[];
  const keep = { status, q, when, payment, vehicle, driver, from, to };

  return (
    <>
      <PageTitle title={nav("bookings")} action={<Search path="/bookings" value={q} keep={{ ...keep, q: undefined, page: undefined }} />} />
      <ul aria-label={t("overview")} className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
        {cards.map(([label, value, filter]) => (
          <li key={label}>
            <Link href={filter ? `/bookings?status=${filter}` : "/bookings"} className="panel block h-full p-4 hover:border-cyan">
              <span className="block text-sm text-muted">{label}</span>
              <span className="title mt-1 block text-2xl">{show.count(value)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Filters path="/bookings" param="status" current={status} keep={{ ...keep, status: undefined }} options={statuses.map((value) => ({ value, label: t(`status.${value}`) }))} />
      <form action="/bookings" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto] lg:items-end">
        {status && <input type="hidden" name="status" value={status} />}
        {q && <input type="hidden" name="q" value={q} />}
        <label className="grid gap-1 text-sm">{t("paymentLabel")}
          <select name="payment" defaultValue={payment ?? ""} className="field">
            <option value="">{t("any")}</option>
            {paymentStatuses.map((value) => <option key={value} value={value}>{t(`paymentStatus.${value}`)}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">{t("vehicle")}
          <select name="vehicle" defaultValue={vehicle ?? ""} className="field">
            <option value="">{t("any")}</option>
            {vehicles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">{t("driver")}
          <select name="driver" defaultValue={driver ?? ""} className="field">
            <option value="">{t("any")}</option>
            {drivers.map((item) => <option key={item.id} value={item.id}>{item.full_name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">{t("from")}<input type="date" name="from" defaultValue={from} className="field" /></label>
        <label className="grid gap-1 text-sm">{t("to")}<input type="date" name="to" defaultValue={to} className="field" /></label>
        <div className="flex gap-2"><button type="submit" className="button">{t("apply")}</button><Link href="/bookings" className="button button-quiet">{t("clear")}</Link></div>
      </form>
      {when && <p className="mt-4">{t("todayOnly")} <Link href="/bookings" className="link">{t("showAll")}</Link></p>}
      <Panel className="mt-5">
        {rows.length === 0 ? (
          Number(overview.total) > 0 ? <Empty>{t("noMatch")}</Empty> : (
            <div className="rounded-xl border border-dashed border-line px-5 py-8 text-center">
              <p className="title text-lg">{t("emptyTitle")}</p>
              <p className="mx-auto mt-2 max-w-xl text-muted">{(bookable.count ?? 0) > 0 ? t("emptyReady") : t("emptySetup")}</p>
              {(bookable.count ?? 0) === 0 && <Link href="/vehicles" className="button mt-4">{t("setUpFleet")}</Link>}
            </div>
          )
        ) : (
          <Table head={[t("reference"), t("customer"), t("trip"), t("starts"), t("fare"), t("statusLabel")]}>
            {rows.map((row) => (
              <tr key={row.id}>
                <td><Link href={`/bookings/${row.id}`} className="link whitespace-nowrap">{row.reference}</Link></td>
                <td>{row.contact_name}<span className="block text-sm whitespace-nowrap text-muted">{row.contact_phone}</span></td>
                <td>{row.pickup_location} → {row.drop_location}<span className="block text-sm text-muted">{row.vehicle_name}</span></td>
                <td className="whitespace-nowrap">{show.time(row.starts_at)}</td>
                <td className="whitespace-nowrap">{row.final_fare !== null ? show.money(row.final_fare) : row.estimated_total !== null ? `~ ${show.money(row.estimated_total)}` : t("quoteNeeded")}</td>
                <td><Pill status={row.status}>{t(`status.${row.status}`)}</Pill><span className="mt-1 block text-sm text-muted">{t(`paymentStatus.${row.payment_status}`)}</span></td>
              </tr>
            ))}
          </Table>
        )}
        <Pages path="/bookings" page={page} total={count ?? 0} size={PAGE_SIZE} keep={keep} />
      </Panel>
    </>
  );
}
