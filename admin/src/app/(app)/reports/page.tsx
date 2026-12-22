import { Download } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Bars } from "@/components/Charts";
import { PrintButton } from "@/components/PrintButton";
import { Empty, PageTitle, Panel, Pill, Stat, Table, withQuery } from "@/components/ui";
import { businessNames, getBusiness, requireOwner, type BusinessSlug } from "@/lib/access";
import { getShow, indiaDate, indiaDay } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

interface Travel {
  bookings_by_status: Record<string, number>;
  bookings_by_day: { day: string; count: number }[];
  conversion: { created: number; confirmed: number; completed: number };
  payments_received: number;
  payments_by_method: Record<string, number>;
  refunds: { count: number; processed: number; open: number; failed: number };
  payment_attempts: Record<string, number>;
  pending_payments: { count: number; amount: number };
  upcoming_trips: number;
  active_trips: number;
  cancellations: { count: number; by_customer: number; by_staff: number; fees: number };
  vehicle_utilization: { name: string; registration_number: string | null; trips: number; hours: number; percent: number }[];
  driver_utilization: { name: string; status: string; trips: number; declines: number; hours: number; km: number }[];
}
interface Report {
  travel: Travel | null;
  enquiries_by_business: Record<string, number>;
  enquiries_by_status: Record<string, number>;
  new_customers: number | null;
}

const isDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("reports") };
}

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  await requireOwner();
  const params = await searchParams;
  const from = isDate(params.from) ? params.from : indiaDate(indiaDay(-29));
  const to = isDate(params.to) ? params.to : indiaDate(new Date());
  const business = await getBusiness();
  const t = await getTranslations("report");
  const nav = await getTranslations("nav");
  const booking = await getTranslations("booking");
  const enquiry = await getTranslations("enquiry");
  const errors = await getTranslations("errors");
  const show = await getShow();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_report", { p_from: from, p_to: to, p_business: business ?? null });
  if (error && error.message !== "INVALID_DATES") throw new Error(error.message);
  const report = data as Report | null;
  const numbers = (value: number) => show.count(Number(value));
  const travel = report?.travel ?? null;
  const percent = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–");
  const keep = { from, to };

  return (
    <>
      <PageTitle
        title={nav("reports")}
        text={t("intro")}
        action={<>
          <PrintButton label={t("print")} />
          {travel && <a href={withQuery("/reports/export", keep)} className="button button-quiet no-print"><Download aria-hidden="true" className="size-4" /> {t("export")}</a>}
        </>}
      />
      <form action="/reports" className="no-print mb-6 flex flex-wrap items-end gap-3">
        <label className="grid gap-1.5">{t("from")}<input type="date" name="from" defaultValue={from} className="field" /></label>
        <label className="grid gap-1.5">{t("to")}<input type="date" name="to" defaultValue={to} className="field" /></label>
        <button type="submit" className="button">{t("show")}</button>
      </form>
      <p className="mb-4 text-sm text-muted">{t("scope", { business: business ? businessNames[business] : t("allBusinesses"), from: show.date(from), to: show.date(to) })}</p>

      {!report ? <p role="alert" className="text-danger">{errors("REPORT_DATES")}</p> : (
        <div className="grid gap-6">
          {travel && (
            <>
              <section aria-label={t("travelSummary")} className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                <Stat label={t("created")} value={numbers(travel.conversion.created)} />
                <Stat label={t("confirmedShare")} value={percent(travel.conversion.confirmed, travel.conversion.created)} note={t("ofCreated", { count: travel.conversion.confirmed })} />
                <Stat label={t("completed")} value={numbers(travel.conversion.completed)} />
                <Stat label={t("payments")} value={show.money(travel.payments_received)} />
                <Stat label={t("net")} value={show.money(Number(travel.payments_received) - Number(travel.refunds.processed))} note={t("afterRefunds")} />
                <Stat label={t("pendingPayments")} value={show.money(travel.pending_payments.amount)} note={t("bookingsCount", { count: travel.pending_payments.count })} />
                <Stat label={t("refunded")} value={show.money(travel.refunds.processed)} note={t("refundsOpen", { amount: show.money(travel.refunds.open) })} />
                <Stat label={t("failedPayments")} value={numbers(travel.payment_attempts.failed ?? 0)} note={t("attempts", { count: Object.values(travel.payment_attempts).reduce((a, b) => a + Number(b), 0) })} />
                <Stat label={t("upcoming")} value={numbers(travel.upcoming_trips)} note={t("now")} />
                <Stat label={t("active")} value={numbers(travel.active_trips)} note={t("now")} />
              </section>

              <div className="grid gap-6 lg:grid-cols-2">
                <Panel title={t("bookingsByDay")}>
                  {travel.bookings_by_day.length === 0 ? <Empty>{t("none")}</Empty>
                    : <Bars format={numbers} rows={travel.bookings_by_day.map(({ day, count }) => ({ label: show.date(day), value: count }))} />}
                </Panel>
                <Panel title={t("bookings")}>
                  {Object.keys(travel.bookings_by_status).length === 0 ? <Empty>{t("none")}</Empty>
                    : <Bars format={numbers} rows={Object.entries(travel.bookings_by_status).map(([key, value]) => ({ label: booking(`status.${key}`), value }))} />}
                </Panel>
                <Panel title={t("paymentsByMethod")}>
                  {Object.keys(travel.payments_by_method).length === 0 ? <Empty>{t("none")}</Empty>
                    : <Bars format={(value) => show.money(value)} rows={Object.entries(travel.payments_by_method).map(([key, value]) => ({ label: booking(`paymentMethod.${key}`), value: Number(value) }))} />}
                </Panel>
                <Panel title={t("cancellations")}>
                  <dl className="grid grid-cols-2 gap-4">
                    {[
                      [t("cancelledCount"), numbers(travel.cancellations.count)],
                      [t("byCustomer"), numbers(travel.cancellations.by_customer)],
                      [t("byStaff"), numbers(travel.cancellations.by_staff)],
                      [t("fees"), show.money(travel.cancellations.fees)],
                    ].map(([label, value]) => (
                      <div key={label}><dt className="text-sm text-muted">{label}</dt><dd className="title text-xl">{value}</dd></div>
                    ))}
                  </dl>
                </Panel>
              </div>

              <Panel title={t("vehicleUse")}>
                <p className="mb-3 text-sm text-muted">{t("vehicleUseText")}</p>
                {travel.vehicle_utilization.length === 0 ? <Empty>{t("noVehicles")}</Empty> : (
                  <Table head={[t("vehicle"), t("trips"), t("hours"), t("utilisation")]}>
                    {travel.vehicle_utilization.map((row) => (
                      <tr key={`${row.name}-${row.registration_number}`}>
                        <td>{row.name}{row.registration_number && <span className="block text-sm text-muted">{row.registration_number}</span>}</td>
                        <td>{numbers(row.trips)}</td>
                        <td>{numbers(row.hours)}</td>
                        <td>{row.percent}%</td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Panel>
              <Panel title={t("driverUse")}>
                {travel.driver_utilization.length === 0 ? <Empty>{t("noDrivers")}</Empty> : (
                  <Table head={[t("driver"), t("trips"), t("declines"), t("hours"), t("km")]}>
                    {travel.driver_utilization.map((row, index) => (
                      <tr key={`${row.name}-${index}`}>
                        <td>{row.name} <Pill status={row.status}>{t(`driverStatus.${row.status}`)}</Pill></td>
                        <td>{numbers(row.trips)}</td>
                        <td>{numbers(row.declines)}</td>
                        <td>{numbers(row.hours)}</td>
                        <td>{numbers(row.km)}</td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Panel>
            </>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            {report.new_customers !== null && <Panel title={t("customers")}><p className="title text-4xl">{numbers(report.new_customers)}</p></Panel>}
            <Panel title={t("enquiries")}>
              {Object.keys(report.enquiries_by_business).length === 0 ? <Empty>{t("none")}</Empty>
                : <Bars format={numbers} rows={Object.entries(report.enquiries_by_business).map(([key, value]) => ({ label: businessNames[key as BusinessSlug] ?? enquiry("general"), value }))} />}
            </Panel>
            <Panel title={t("enquiryStatus")}>
              {Object.keys(report.enquiries_by_status).length === 0 ? <Empty>{t("none")}</Empty>
                : <Bars format={numbers} rows={Object.entries(report.enquiries_by_status).map(([key, value]) => ({ label: enquiry(`status.${key}`), value }))} />}
            </Panel>
          </div>
          {!travel && business && business !== "kalai-travels" && <p className="text-muted">{t("enquiryOnly")}</p>}
        </div>
      )}
    </>
  );
}
