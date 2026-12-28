import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Empty, Filters, PageTitle, Pages, Panel, Pill, Search, Table } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { cleanSearch, need, oneOf, PAGE_SIZE, pageOf } from "@/lib/data";
import { orderStatuses, orderTone, type ShippingAddress } from "@/lib/eco";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("eco.tabs"))("orders") };
}

const groups = {
  active: ["confirmed", "processing", "packed", "shipped", "out_for_delivery"],
  unpaid: ["pending_payment", "payment_failed"],
  attention: ["cancellation_requested", "refund_initiated"],
  closed: ["delivered", "cancelled", "refunded"],
} as const;

interface Row {
  id: string; number: string; status: string; payment_method: string; payment_status: string; total: number; created_at: string;
  shipping_address: ShippingAddress; items: { count: number }[];
}

export default async function EcoOrders({ searchParams }: PageProps<"/eco/orders">) {
  await requireOwner();
  const params = await searchParams;
  const group = oneOf(params.group, Object.keys(groups) as (keyof typeof groups)[]);
  const status = oneOf(params.status, orderStatuses);
  const method = oneOf(params.method, ["online", "cod"] as const);
  const q = cleanSearch(params.q);
  const page = pageOf(params.page);
  const [t, show, supabase] = await Promise.all([getTranslations("eco"), getShow(), createClient()]);

  let query = supabase.from("eco_orders")
    .select("id, number, status, payment_method, payment_status, total, created_at, shipping_address, items:eco_order_items(count)", { count: "exact" })
    .order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  else if (group) query = query.in("status", [...groups[group]]);
  if (method) query = query.eq("payment_method", method);
  if (q) query = query.or(`number.ilike.%${q}%,contact_email.ilike.%${q}%,contact_phone.ilike.%${q}%,shipping_address->>full_name.ilike.%${q}%`);
  const result = await query;
  const rows = need(result) as unknown as Row[];
  const keep = { group, status, method, q: q || undefined };

  return (
    <>
      <PageTitle title={t("tabs.orders")} text={t("order.listText")} />
      <div className="mb-5 grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Filters path="/eco/orders" param="group" current={status ? undefined : group} keep={{ ...keep, group: undefined, status: undefined }}
            options={(Object.keys(groups) as (keyof typeof groups)[]).map((value) => ({ value, label: t(`order.groups.${value}`) }))} />
          <Search path="/eco/orders" value={q} keep={{ group, status, method }} />
        </div>
        <Filters path="/eco/orders" param="method" current={method} keep={{ ...keep, method: undefined }}
          options={[{ value: "online", label: t("order.online") }, { value: "cod", label: t("order.cod") }]} />
        {status && <p className="text-muted">{t("order.showingStatus", { status: t(`status.${status}`) })} <Link href="/eco/orders" className="link">{t("order.showAll")}</Link></p>}
      </div>
      <Panel>
        {rows.length === 0 ? <Empty>{q || group || status || method ? t("order.noMatch") : t("order.none")}</Empty> : (
          <Table head={[t("order.number"), t("order.customer"), t("order.placed"), t("order.total"), t("order.payment"), t("order.status")]}>
            {rows.map((row) => (
              <tr key={row.id}>
                <td><Link href={`/eco/orders/${row.id}`} className="link font-semibold">{row.number}</Link><span className="block text-sm text-muted">{t("order.items", { count: row.items[0]?.count ?? 0 })}</span></td>
                <td>{row.shipping_address?.full_name}<span className="block text-sm text-muted">{[row.shipping_address?.city, row.shipping_address?.postal_code].filter(Boolean).join(" ")}</span></td>
                <td className="whitespace-nowrap">{show.time(row.created_at)}</td>
                <td className="font-semibold tabular-nums">{show.money(row.total)}</td>
                <td><span className="block">{t(row.payment_method === "cod" ? "order.cod" : "order.online")}</span><Pill status={orderTone[row.payment_status] ?? row.payment_status}>{t(`payment.${row.payment_status}`)}</Pill></td>
                <td><Pill status={orderTone[row.status]}>{t(`status.${row.status}`)}</Pill></td>
              </tr>
            ))}
          </Table>
        )}
        <Pages path="/eco/orders" page={page} total={result.count ?? 0} size={PAGE_SIZE} keep={keep} />
      </Panel>
    </>
  );
}
