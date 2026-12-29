import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Bars, MonthChart } from "@/components/Charts";
import { AutoRefresh } from "@/components/HeaderTools";
import { Empty, PageTitle, Panel, Pill, Stat, StatGrid, Table } from "@/components/ui";
import { businessNames, getBusiness, requireOwner, type BusinessSlug } from "@/lib/access";
import { axisMoney, getDashboard, getStoreDashboard, monthName, type StoreDashboard } from "@/lib/dashboard";
import { need } from "@/lib/data";
import { describeLog } from "@/lib/log";
import { describeNotice, type Notice } from "@/lib/notices";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

interface Row { id: string; reference: string; contact_name: string; vehicle_name: string; starts_at: string; pickup_location: string; drop_location: string; status: string }
const columns = "id, reference, contact_name, vehicle_name, starts_at, pickup_location, drop_location, status";
const none = Promise.resolve([]);

export default async function OverviewPage() {
  const owner = await requireOwner();
  const business = await getBusiness();
  const t = await getTranslations("overview");
  const nav = await getTranslations("nav");
  const status = await getTranslations("booking.status");
  const enquiry = await getTranslations("enquiry");
  const method = await getTranslations("booking.paymentMethod");
  const show = await getShow();
  const month = await monthName();
  const axis = await axisMoney();
  const supabase = await createClient();
  const trips = !business || business === "kalai-travels";
  const plates = !business || business === "kalai-eco-plates";
  const storeText = await getTranslations("eco.overview");

  let enquiryQuery = supabase.from("customer_enquiries").select("id, subject, name, status, business_slug, created_at").in("status", ["new", "in_progress"]).order("created_at").limit(5);
  if (business) enquiryQuery = enquiryQuery.eq("business_slug", business);
  let logQuery = supabase.from("activity_logs").select("id, action, entity, created_at").neq("entity", "security").order("id", { ascending: false }).limit(6);
  if (business) logQuery = logQuery.eq("business_slug", business);

  const [data, store, plateCustomers, waiting, active, payments, enquiries, logs, notices] = await Promise.all([
    getDashboard(business),
    plates ? getStoreDashboard() : Promise.resolve(null as StoreDashboard | null),
    // The customer list counts store buyers and enquirers together, so this matches Customer Management.
    business === "kalai-eco-plates"
      ? supabase.rpc("owner_customers", { p_business: business, p_limit: 1 }).then(({ data: rows }) => (rows as { total: number }[] | null)?.[0]?.total ?? 0)
      : Promise.resolve(null as number | null),
    trips ? supabase.from("bookings").select(columns).eq("status", "pending").order("created_at").limit(5).then(need) as Promise<Row[]> : none as Promise<Row[]>,
    trips ? supabase.from("bookings").select(columns).in("status", ["driver_en_route", "driver_arrived", "trip_started"]).order("starts_at").limit(5).then(need) as Promise<Row[]> : none as Promise<Row[]>,
    trips ? supabase.from("payments").select("id, amount, method, created_at, bookings(id, reference)").order("created_at", { ascending: false }).limit(5).then(need) : none,
    enquiryQuery.then(need),
    logQuery.then(need),
    supabase.from("notifications").select("id, type, data, read_at, created_at").eq("user_id", owner.id).is("read_at", null).order("created_at", { ascending: false }).limit(5).then(need) as Promise<Notice[]>,
  ]);
  const logText = await describeLog();
  const noticeText = await describeNotice();
  const { travel, months } = data;
  const money = travel?.money;
  const net = (row: { captured: number | string; refunded: number | string }) => Number(row.captured) - Number(row.refunded);
  const count = (value: number) => show.count(value);
  const series = (pick: (row: (typeof months)[number]) => number, shown: (value: number) => string) =>
    months.map((row) => ({ label: month(row.month), value: pick(row), shown: shown(pick(row)) }));
  const chart = (title: string, points: ReturnType<typeof series>, kind: "columns" | "line", isMoney = false) => (
    <Panel title={title}>
      {points.some(({ value }) => value !== 0)
        ? <MonthChart points={points} kind={kind} axis={isMoney ? axis : count} head={[t("month"), title]} whole={!isMoney} />
        : <Empty>{t("noData")}</Empty>}
    </Panel>
  );
  const bookingTable = (rows: Row[]) => (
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
      <AutoRefresh seconds={60} />
      <PageTitle title={nav("overview")} text={t("hello", { name: owner.name, business: business ? businessNames[business] : t("everything") })} />
      <div className="grid gap-6">
        {money && (
          <StatGrid label={t("moneyTitle")}>
            <Stat label={t("net")} value={show.money(Number(money.captured) - Number(money.refunded))} note={t("netNote")} href="/finance" />
            <Stat label={t("captured")} value={show.money(money.captured)} note={t("capturedNote")} href="/finance" />
            <Stat label={t("pendingPayments")} value={show.money(money.pending.amount)} note={t("bookingsCount", { count: money.pending.count })} href="/finance" />
            <Stat label={t("failedPayments")} value={count(money.failed.count)} note={t("failedNote")} href="/finance?view=attempts" />
            <Stat label={t("refundRequests")} value={count(money.refunds_open.count)} note={show.money(money.refunds_open.amount)} href="/finance?view=refunds" />
          </StatGrid>
        )}
        <StatGrid label={t("operations")}>
          {travel && (
            <>
              <Stat label={t("totalBookings")} value={count(travel.bookings.total)} href="/bookings" />
              <Stat label={t("pending")} value={count(travel.bookings.pending)} href="/bookings?status=pending" />
              <Stat label={t("confirmed")} value={count(travel.bookings.confirmed)} href="/bookings?status=confirmed" />
              <Stat label={t("activeTrips")} value={count(travel.bookings.active)} href="/live" />
              <Stat label={t("completedTrips")} value={count(travel.bookings.completed)} href="/bookings?status=trip_completed" />
              <Stat label={t("drivers")} value={count(travel.drivers)} note={t("driversNote", { active: travel.active_drivers, waiting: travel.drivers_to_verify })} href="/drivers" />
              <Stat label={t("vehicles")} value={count(travel.active_vehicles)} href="/vehicles" />
            </>
          )}
          <Stat label={t("customers")} value={count(plateCustomers ?? data.customers)} href="/customers" />
          <Stat label={t("enquiries")} value={count(data.enquiries.open)} note={t("enquiriesNote", { count: data.enquiries.new })} href="/enquiries?status=new" />
          <Stat label={t("quotes")} value={count(data.enquiries.quotes_waiting)} note={t("quotesNote", { amount: show.money(data.enquiries.accepted_value) })} href="/enquiries?quote=sent" />
        </StatGrid>

        {store && (
          <StatGrid label={t("storeTitle")}>
            <Stat label={business ? storeText("salesTotal") : t("storeSales")} value={show.money(store.sales.total)}
              note={store.sales.refunded ? storeText("afterRefunds", { amount: show.money(store.sales.refunded) }) : t("storeSalesNote")} href="/eco" />
            <Stat label={storeText("salesMonth")} value={show.money(store.sales.month)} href="/eco" />
            <Stat label={business ? storeText("orders") : t("storeOrders")} value={count(store.orders.total)} href="/eco/orders" />
            <Stat label={storeText("toProcess")} value={count(store.orders.pending)} href="/eco/orders?status=confirmed" />
            <Stat label={storeText("inProgress")} value={count(store.orders.pending + store.orders.processing + store.orders.shipping)} href="/eco/orders?group=active" />
            <Stat label={storeText("codToCollect")} value={show.money(store.sales.cod_to_collect)} href="/eco/orders?group=active" />
          </StatGrid>
        )}

        <div className="grid gap-6 xl:grid-cols-2">
          {store && chart(business ? storeText("salesByMonth") : t("storeTrend"),
            store.months.map((row) => ({ label: month(row.month), value: Number(row.sales), shown: show.money(row.sales) })), "columns", true)}
          {store && business && chart(storeText("ordersByMonth"),
            store.months.map((row) => ({ label: month(row.month), value: Number(row.orders), shown: count(row.orders) })), "line")}
          {travel && chart(t("revenueTrend"), series(net, show.money), "columns", true)}
          {travel && chart(t("bookingTrend"), series((row) => row.bookings, count), "line")}
          {chart(t("enquiryTrend"), series((row) => row.enquiries, count), "line")}
          {!business && chart(t("customerGrowth"), series((row) => row.customers, count), "columns")}
        </div>

        {!business && (
          <Panel title={t("byBusiness")}>
            <div className="grid gap-4 md:grid-cols-3">
              {data.businesses.map((row) => (
                <div key={row.slug} className="rounded-2xl border border-line p-4">
                  <p className="title">{businessNames[row.slug]}</p>
                  <dl className="mt-3 grid gap-1.5">
                    {([
                      row.slug === "kalai-travels" ? [t("totalBookings"), count(row.bookings)]
                        : row.slug === "kalai-eco-plates" && store ? [t("storeOrders"), count(store.orders.total)]
                        : [t("quotesAccepted"), show.money(row.accepted_value)],
                      [t("revenue"), row.slug === "kalai-travels" ? show.money(row.net)
                        : row.slug === "kalai-eco-plates" && store ? show.money(store.sales.total) : t("notTracked")],
                      [t("openEnquiries"), count(row.open_enquiries)],
                    ] as [string, string][]).map(([label, value]) => (
                      <div key={label} className="flex justify-between gap-3"><dt className="text-muted">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
            <p className="mt-4 text-sm text-muted">{t("notTrackedText")}</p>
            {data.enquiries.total > 0 && (
              <div className="mt-6 max-w-xl"><h3 className="mb-3 font-semibold">{t("enquiriesByBusiness")}</h3>
                <Bars format={count} rows={data.businesses.map((row) => ({ label: businessNames[row.slug], value: row.enquiries }))} />
              </div>
            )}
          </Panel>
        )}

        {travel && (
          <Panel title={t("monthly")}>
            <Table head={[t("month"), t("transactions"), t("captured"), t("refunded"), t("net")]}>
              {months.slice(-6).reverse().map((row) => (
                <tr key={row.month}>
                  <td>{month(row.month)}</td><td>{count(row.transactions)}</td><td>{show.money(row.captured)}</td><td>{show.money(row.refunded)}</td>
                  <td className="font-semibold">{show.money(net(row))}</td>
                </tr>
              ))}
            </Table>
          </Panel>
        )}

        {travel && (
          <>
            <Panel title={t("waiting")}>{waiting.length ? bookingTable(waiting) : <Empty>{t("waitingEmpty")}</Empty>}</Panel>
            <Panel title={t("activeNow")} action={<Link href="/live" className="link">{nav("live")}</Link>}>{active.length ? bookingTable(active) : <Empty>{t("activeEmpty")}</Empty>}</Panel>
          </>
        )}
        <div className="grid gap-6 xl:grid-cols-2">
          <Panel title={t("pendingEnquiries")} action={<Link href="/enquiries" className="link">{t("all")}</Link>}>
            {enquiries.length === 0 ? <Empty>{t("enquiriesEmpty")}</Empty> : (
              <ul className="divide-y divide-line">
                {enquiries.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0"><Link href={`/enquiries/${row.id}`} className="link break-words">{row.subject}</Link><span className="block text-sm text-muted">{row.name} · {row.business_slug ? businessNames[row.business_slug as BusinessSlug] : enquiry("general")}</span></span>
                    <Pill status={row.status}>{enquiry(`status.${row.status}`)}</Pill>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {travel && (
            <Panel title={t("recentPayments")} action={<Link href="/finance" className="link">{t("all")}</Link>}>
              {payments.length === 0 ? <Empty>{t("paymentsEmpty")}</Empty> : (
                <ul className="divide-y divide-line">
                  {(payments as unknown as { id: string; amount: number; method: string; created_at: string; bookings: { id: string; reference: string } }[]).map((row) => (
                    <li key={row.id} className="flex items-center justify-between gap-3 py-3">
                      <span><Link href={`/bookings/${row.bookings.id}`} className="link">{row.bookings.reference}</Link><span className="block text-sm text-muted">{method(row.method)} · {show.time(row.created_at)}</span></span>
                      <span className="font-semibold">{show.money(row.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
          <Panel title={t("notices")} action={<Link href="/notifications" className="link">{t("all")}</Link>}>
            {notices.length === 0 ? <Empty>{t("noticesEmpty")}</Empty> : (
              <ul className="divide-y divide-line">
                {notices.map((row) => {
                  const { text, href } = noticeText(row);
                  return <li key={row.id} className="py-3">{href ? <Link href={href} className="link">{text}</Link> : text}<span className="block text-sm text-muted">{show.time(row.created_at)}</span></li>;
                })}
              </ul>
            )}
          </Panel>
          <Panel title={t("recentActivity")} action={<Link href="/activity" className="link">{t("all")}</Link>}>
            {logs.length === 0 ? <Empty>{t("activityEmpty")}</Empty> : (
              <ul className="divide-y divide-line">
                {logs.map((row) => <li key={row.id} className="py-3">{logText(row)}<span className="block text-sm text-muted">{show.time(row.created_at)}</span></li>)}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
