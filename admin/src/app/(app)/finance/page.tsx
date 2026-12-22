import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Empty, Filters, Pages, PageTitle, Panel, Pill, Stat, StatGrid, Table } from "@/components/ui";
import { travelsOnly } from "@/components/TravelsOnly";
import { requireOwner } from "@/lib/access";
import { getDashboard } from "@/lib/dashboard";
import { oneOf, PAGE_SIZE, pageOf } from "@/lib/data";
import { isRazorpayConfigured } from "@/lib/razorpay";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

const views = ["payments", "refunds", "attempts"] as const;
type Linked = { bookings: { id: string; reference: string; contact_name: string } | null };

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("finance") };
}

/**
 * What was sold, what was received, and what was given back, kept apart. A payment is recorded only
 * after Razorpay confirms it, or when cash is entered on a booking; nothing here can be edited.
 */
export default async function PaymentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireOwner();
  const params = await searchParams;
  const view = oneOf(params.view, views) ?? "payments";
  const method = oneOf(params.method, ["cash", "online"] as const);
  const page = pageOf(params.page);
  const t = await getTranslations("payments");
  const booking = await getTranslations("booking");
  const nav = await getTranslations("nav");
  const other = await travelsOnly(nav("finance"));
  if (other) return other;
  const show = await getShow();
  const { travel } = await getDashboard("kalai-travels", 1);
  const money = travel!.money;
  const supabase = await createClient();
  const range = [(page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1] as const;
  const bookingLink = (row: Linked) => row.bookings && (
    <Link href={`/bookings/${row.bookings.id}`} className="link whitespace-nowrap">{row.bookings.reference}</Link>
  );

  let body;
  let total = 0;
  if (view === "payments") {
    let query = supabase.from("payments").select("id, amount, method, provider_reference, note, created_at, bookings(id, reference, contact_name)", { count: "exact" })
      .order("created_at", { ascending: false }).range(...range);
    if (method) query = query.eq("method", method);
    const { data, count, error } = await query;
    if (error) throw new Error(error.message);
    total = count ?? 0;
    const rows = data as unknown as ({ id: string; amount: number; method: string; provider_reference: string | null; note: string | null; created_at: string } & Linked)[];
    body = rows.length === 0 ? <Empty>{t("empty")}</Empty> : (
      <Table head={[t("date"), booking("reference"), booking("customer"), t("method"), t("reference"), t("amount")]}>
        {rows.map((row) => (
          <tr key={row.id}>
            <td className="whitespace-nowrap">{show.time(row.created_at)}</td>
            <td>{bookingLink(row)}</td>
            <td>{row.bookings?.contact_name}</td>
            <td>{booking(`paymentMethod.${row.method}`)}</td>
            <td className="font-mono text-sm">{row.provider_reference ?? row.note ?? ""}</td>
            <td className="whitespace-nowrap font-semibold">{show.money(row.amount)}</td>
          </tr>
        ))}
      </Table>
    );
  } else if (view === "refunds") {
    const { data, count, error } = await supabase.from("refunds").select("id, amount, status, reason, failure_reason, provider_refund_id, created_at, bookings(id, reference, contact_name)", { count: "exact" })
      .order("created_at", { ascending: false }).range(...range);
    if (error) throw new Error(error.message);
    total = count ?? 0;
    const rows = data as unknown as ({ id: string; amount: number; status: string; reason: string | null; failure_reason: string | null; provider_refund_id: string | null; created_at: string } & Linked)[];
    body = rows.length === 0 ? <Empty>{t("emptyRefunds")}</Empty> : (
      <Table head={[t("date"), booking("reference"), booking("customer"), t("reason"), booking("statusLabel"), t("amount")]}>
        {rows.map((row) => (
          <tr key={row.id}>
            <td className="whitespace-nowrap">{show.time(row.created_at)}</td>
            <td>{bookingLink(row)}</td>
            <td>{row.bookings?.contact_name}</td>
            <td>{row.failure_reason ?? row.reason ?? ""}{row.provider_refund_id && <span className="block font-mono text-sm text-muted">{row.provider_refund_id}</span>}</td>
            <td><Pill status={row.status}>{booking(`refundStatus.${row.status}`)}</Pill></td>
            <td className="whitespace-nowrap font-semibold">{show.money(row.amount)}</td>
          </tr>
        ))}
      </Table>
    );
  } else {
    const { data, count, error } = await supabase.from("payment_orders").select("id, provider_order_id, provider_payment_id, amount, status, created_at, bookings(id, reference, contact_name)", { count: "exact" })
      .order("created_at", { ascending: false }).range(...range);
    if (error) throw new Error(error.message);
    total = count ?? 0;
    const rows = data as unknown as ({ id: string; provider_order_id: string; provider_payment_id: string | null; amount: number; status: string; created_at: string } & Linked)[];
    body = rows.length === 0 ? <Empty>{t("emptyAttempts")}</Empty> : (
      <Table head={[t("date"), booking("reference"), booking("customer"), t("reference"), booking("statusLabel"), t("amount")]}>
        {rows.map((row) => (
          <tr key={row.id}>
            <td className="whitespace-nowrap">{show.time(row.created_at)}</td>
            <td>{bookingLink(row)}</td>
            <td>{row.bookings?.contact_name}</td>
            <td className="font-mono text-sm">{row.provider_order_id}{row.provider_payment_id && <span className="block text-muted">{row.provider_payment_id}</span>}</td>
            <td><Pill status={row.status}>{booking(`orderStatus.${row.status}`)}</Pill></td>
            <td className="whitespace-nowrap font-semibold">{show.money(row.amount)}</td>
          </tr>
        ))}
      </Table>
    );
  }

  return (
    <>
      <PageTitle title={nav("finance")} text={t("intro")} />
      {/* The webhook secret lives on the public website, which receives Razorpay's webhooks. */}
      {!isRazorpayConfigured && (
        <p role="status" className="mb-5 rounded-xl border border-[#ffb86b]/40 bg-[#ffb86b]/10 p-4 text-[#ffcf99]">{t("notConfigured")}</p>
      )}
      <StatGrid label={t("summary")}>
        <Stat label={t("bookingValue")} value={show.money(money.booking_value)} note={t("bookingValueNote")} />
        <Stat label={t("captured")} value={show.money(money.captured)} note={t("capturedNote", { online: show.money(money.captured_online), cash: show.money(money.captured_cash) })} />
        <Stat label={t("refunded")} value={show.money(money.refunded)} note={t("refundedNote", { count: money.refunds_done })} />
        <Stat label={t("net")} value={show.money(Number(money.captured) - Number(money.refunded))} note={t("netNote")} />
        <Stat label={t("pending")} value={show.money(money.pending.amount)} note={t("bookingsCount", { count: money.pending.count })} />
        <Stat label={t("refundRequests")} value={show.money(money.refunds_open.amount)} note={t("refundsCount", { count: money.refunds_open.count })} />
        <Stat label={t("failed")} value={show.count(money.failed.count)} note={t("failedNote", { amount: show.money(money.failed.amount) })} />
      </StatGrid>
      <p className="mt-3 mb-8 text-sm text-muted">{t("otherBusinesses")}</p>
      <nav id="records" aria-label={t("viewsLabel")} className="flex scroll-mt-20 flex-wrap gap-2">
        {views.map((value) => (
          <Link
            key={value}
            href={value === "payments" ? "/finance#records" : `/finance?view=${value}#records`}
            aria-current={value === view ? "page" : undefined}
            className={`rounded-full border px-4 py-2 text-sm ${value === view ? "border-cyan bg-cyan font-semibold text-ink" : "border-line text-muted hover:text-white"}`}
          >
            {t(`views.${value}`)}
          </Link>
        ))}
      </nav>
      {view === "payments" && (
        <div className="mt-3"><Filters path="/finance" param="method" current={method} options={[{ value: "cash", label: booking("paymentMethod.cash") }, { value: "online", label: booking("paymentMethod.online") }]} /></div>
      )}
      <Panel className="mt-5">
        {body}
        <Pages path="/finance" page={page} total={total} size={PAGE_SIZE} keep={{ view: view === "payments" ? undefined : view, method }} />
      </Panel>
    </>
  );
}
