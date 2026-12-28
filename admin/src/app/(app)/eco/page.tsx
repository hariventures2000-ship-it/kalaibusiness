import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Bars, MonthChart } from "@/components/Charts";
import { Empty, PageTitle, Panel, Stat, StatGrid, Table } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { axisMoney, monthName } from "@/lib/dashboard";
import { need } from "@/lib/data";
import { storeLink } from "@/lib/eco";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("eco"))("title") };
}

interface StoreDashboard {
  sales: { total: number; today: number; month: number; refunded: number; cod_to_collect: number };
  orders: Record<"total" | "today" | "awaiting_payment" | "pending" | "processing" | "shipping" | "delivered" | "cancellation_requested" | "cancelled", number>;
  customers: number;
  products: { total: number; published: number; draft: number };
  stock: { low: number; out: number };
  enquiries: number;
  reviews_waiting: number;
  months: { month: string; sales: number; orders: number }[];
  best_sellers: { product_id: string; name: string; quantity: number; revenue: number }[];
  low_stock: { id: string; product_id: string; product: string; variant: string; sku: string; stock: number; low_stock_threshold: number }[];
}

/** Sales, orders, stock and what needs attention, all counted from real orders. */
export default async function EcoOverview() {
  await requireOwner();
  const [t, show, month, axis, supabase] = await Promise.all([getTranslations("eco"), getShow(), monthName(), axisMoney(), createClient()]);
  const data = need(await supabase.rpc("eco_dashboard", { p_months: 12 })) as StoreDashboard;
  const store = storeLink();
  const attention = [
    { count: data.orders.pending, label: t("overview.toProcess"), href: "/eco/orders?status=confirmed" },
    { count: data.orders.cancellation_requested, label: t("overview.cancelRequests"), href: "/eco/orders?status=cancellation_requested" },
    { count: data.stock.out, label: t("overview.outOfStock"), href: "/eco/inventory?show=out" },
    { count: data.stock.low, label: t("overview.lowStock"), href: "/eco/inventory?show=low" },
    { count: data.reviews_waiting, label: t("overview.reviewsWaiting"), href: "/eco/reviews" },
    { count: data.enquiries, label: t("overview.openEnquiries"), href: "/enquiries?business=kalai-eco-plates" },
  ].filter((item) => item.count > 0);

  return (
    <>
      <PageTitle title={t("title")} text={t("overview.text")}
        action={store && <a href={store} target="_blank" rel="noopener noreferrer" className="button button-quiet">{t("viewStore")}</a>} />
      <StatGrid label={t("overview.figures")}>
        <Stat label={t("overview.salesTotal")} value={show.money(data.sales.total)} note={data.sales.refunded ? t("overview.afterRefunds", { amount: show.money(data.sales.refunded) }) : undefined} />
        <Stat label={t("overview.salesMonth")} value={show.money(data.sales.month)} />
        <Stat label={t("overview.salesToday")} value={show.money(data.sales.today)} note={t("overview.ordersToday", { count: data.orders.today })} />
        <Stat label={t("overview.orders")} value={show.count(data.orders.total)} href="/eco/orders" />
        <Stat label={t("overview.customers")} value={show.count(data.customers)} />
        <Stat label={t("overview.inProgress")} value={show.count(data.orders.pending + data.orders.processing + data.orders.shipping)} href="/eco/orders?group=active" />
        <Stat label={t("overview.delivered")} value={show.count(data.orders.delivered)} href="/eco/orders?status=delivered" />
        <Stat label={t("overview.codToCollect")} value={show.money(data.sales.cod_to_collect)} />
        <Stat label={t("overview.products")} value={show.count(data.products.published)} note={t("overview.drafts", { count: data.products.draft })} href="/eco/products" />
        <Stat label={t("overview.awaitingPayment")} value={show.count(data.orders.awaiting_payment)} href="/eco/orders?group=unpaid" />
      </StatGrid>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title={t("overview.salesByMonth")}>
          <MonthChart kind="columns" axis={axis} head={[t("overview.month"), t("overview.sales")]}
            points={data.months.map((row) => ({ label: month(row.month), value: Number(row.sales), shown: show.money(row.sales) }))} />
        </Panel>
        <Panel title={t("overview.attention")}>
          {attention.length === 0 ? <Empty>{t("overview.allClear")}</Empty> : (
            <ul className="divide-y divide-line">
              {attention.map((item) => (
                <li key={item.href}><Link href={item.href} className="flex items-center justify-between gap-4 py-3 hover:text-cyan"><span>{item.label}</span><span className="title text-xl tabular-nums">{item.count}</span></Link></li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={t("overview.ordersByMonth")}>
          <MonthChart kind="line" whole axis={(value) => show.count(value)} head={[t("overview.month"), t("overview.orders")]}
            points={data.months.map((row) => ({ label: month(row.month), value: Number(row.orders), shown: show.count(row.orders) }))} />
        </Panel>
        <Panel title={t("overview.bestSellers")}>
          {data.best_sellers.length === 0 ? <Empty>{t("overview.noSales")}</Empty>
            : <Bars rows={data.best_sellers.map((row) => ({ label: row.name, value: Number(row.quantity) }))} format={(value) => t("overview.units", { count: value })} />}
        </Panel>
      </div>

      {data.low_stock.length > 0 && (
        <Panel title={t("overview.lowStockTitle")} className="mt-6" action={<Link href="/eco/inventory?show=low" className="link">{t("overview.openInventory")}</Link>}>
          <Table head={[t("product.name"), t("variant.sku"), t("inventory.stock"), t("variant.lowStock")]}>
            {data.low_stock.map((row) => (
              <tr key={row.id}>
                <td><Link href={`/eco/products/${row.product_id}`} className="link">{row.product}</Link><span className="block text-sm text-muted">{row.variant}</span></td>
                <td className="font-mono text-sm">{row.sku}</td>
                <td className={row.stock === 0 ? "font-semibold text-danger" : "font-semibold text-[#ffcf99]"}>{row.stock}</td>
                <td>{row.low_stock_threshold}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}
    </>
  );
}
