import { getTranslations } from "next-intl/server";
import { Empty, PageTitle, Panel } from "@/components/ui";
import { businessNames, requireAccess, type BusinessSlug } from "@/lib/access";
import { getShow, indiaDate, indiaDay } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

interface Report {
  bookings_by_status: Record<string, number> | null;
  payments_received: number | null;
  top_vehicles: { name: string; trips: number }[] | null;
  enquiries_by_business: Record<string, number>;
  new_customers: number;
}

const isDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("reports") };
}

/** Labelled bars, each with its number, so nothing depends on reading the length alone. */
function Bars({ rows, format }: { rows: { label: string; value: number }[]; format: (value: number) => string }) {
  const most = Math.max(1, ...rows.map(({ value }) => value));
  return (
    <ul className="grid gap-3">
      {rows.map(({ label, value }) => (
        <li key={label}>
          <div className="flex justify-between gap-4"><span>{label}</span><span className="font-semibold tabular-nums">{format(value)}</span></div>
          <div aria-hidden="true" className="mt-1 h-2 rounded-full bg-white/8"><div className="h-full rounded-full bg-violet" style={{ width: `${(value / most) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  await requireAccess("staff");
  const params = await searchParams;
  const from = isDate(params.from) ? params.from : indiaDate(indiaDay(-29));
  const to = isDate(params.to) ? params.to : indiaDate(new Date());
  const t = await getTranslations("report");
  const nav = await getTranslations("nav");
  const booking = await getTranslations("booking.status");
  const enquiry = await getTranslations("enquiry");
  const errors = await getTranslations("errors");
  const show = await getShow();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_report", { p_from: from, p_to: to });
  if (error && error.message !== "INVALID_DATES") throw new Error(error.message);
  const report = data as Report | null;
  const numbers = (value: number) => show.count(Number(value));

  return (
    <>
      <PageTitle title={nav("reports")} text={t("intro")} />
      <form action="/reports" className="mb-6 flex flex-wrap items-end gap-3">
        <label className="grid gap-1.5">{t("from")}<input type="date" name="from" defaultValue={from} className="field" /></label>
        <label className="grid gap-1.5">{t("to")}<input type="date" name="to" defaultValue={to} className="field" /></label>
        <button type="submit" className="button">{t("show")}</button>
      </form>
      {!report ? <p role="alert" className="text-danger">{errors("REPORT_DATES")}</p> : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title={t("customers")}><p className="title text-4xl">{numbers(report.new_customers)}</p></Panel>
          {report.payments_received !== null && <Panel title={t("payments")}><p className="title text-4xl">{show.money(report.payments_received)}</p></Panel>}
          {report.bookings_by_status && (
            <Panel title={t("bookings")}>
              {Object.keys(report.bookings_by_status).length === 0 ? <Empty>{t("none")}</Empty>
                : <Bars format={numbers} rows={Object.entries(report.bookings_by_status).map(([key, value]) => ({ label: booking(key), value }))} />}
            </Panel>
          )}
          <Panel title={t("enquiries")}>
            {Object.keys(report.enquiries_by_business).length === 0 ? <Empty>{t("none")}</Empty>
              : <Bars format={numbers} rows={Object.entries(report.enquiries_by_business).map(([key, value]) => ({ label: businessNames[key as BusinessSlug] ?? enquiry("general"), value }))} />}
          </Panel>
          {report.top_vehicles && (
            <Panel title={t("vehicles")}>
              {report.top_vehicles.length === 0 ? <Empty>{t("none")}</Empty>
                : <Bars format={numbers} rows={report.top_vehicles.map(({ name, trips }) => ({ label: name, value: trips }))} />}
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
