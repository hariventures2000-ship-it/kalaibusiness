import { CircleDollarSign, MapPin, Package, Truck } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EcoOrderTable } from "@/components/account/EcoOrderTable";
import { Empty, PageTitle, Panel } from "@/components/account/Panel";
import { StatCard } from "@/components/account/Widgets";
import { SiteLink } from "@/components/ui/SiteLink";
import { requireAccount } from "@/lib/auth";
import { getAddresses, getOrders } from "@/lib/eco/catalog";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Kalai Eco Plates" };

export default async function EcoOverview({ params }: PageProps<"/[locale]/dashboard/eco-plates">) {
  const { profile } = await requireAccount("/dashboard/eco-plates");
  const { locale } = await params;
  const [t, orders, addresses] = await Promise.all([getTranslations("eco.account"), getOrders(profile.id, { limit: 100 }), getAddresses()]);
  const active = orders.filter((o) => ["confirmed", "processing", "packed", "shipped", "out_for_delivery", "cancellation_requested"].includes(o.status)).length;
  const spent = orders.filter((o) => ["paid", "partially_refunded"].includes(o.payment_status)).reduce((sum, o) => sum + o.total, 0);
  const unpaid = orders.filter((o) => o.payment_method === "online" && ["pending_payment", "payment_failed"].includes(o.status));
  return (
    <>
      <PageTitle title={t("overviewTitle")} text={t("overviewText")}
        action={<SiteLink href="/businesses/kalai-eco-plates/shop" className="font-semibold text-accent underline-offset-4 hover:underline">{t("shop")}</SiteLink>} />
      <section aria-label={t("stats")} className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Package} label={t("orders")} value={orders.length} href="/dashboard/eco-plates/orders" />
        <StatCard icon={Truck} label={t("activeOrders")} value={active} tone="cyan" href="/dashboard/eco-plates/orders?group=active" />
        <StatCard icon={CircleDollarSign} label={t("spent")} value={formatMoney(locale, spent)} tone="green" />
        <StatCard icon={MapPin} label={t("addresses")} value={addresses.length} href="/dashboard/eco-plates/addresses" />
      </section>
      {unpaid.length > 0 && (
        <p role="status" className="mb-6 rounded-2xl border border-[#ffb86b]/40 bg-[#ffb86b]/10 px-4 py-3 text-[#ffcf99]">
          {t("unpaid", { count: unpaid.length })} <SiteLink href={`/businesses/kalai-eco-plates/orders/${unpaid[0].number}`} className="font-semibold underline">{t("payNow")}</SiteLink>
        </p>
      )}
      <Panel title={t("recent")} action={orders.length > 5 ? <SiteLink href="/dashboard/eco-plates/orders" className="text-sm text-accent hover:underline">{t("viewAll")}</SiteLink> : undefined}>
        {orders.length === 0
          ? <Empty action={<SiteLink href="/businesses/kalai-eco-plates/shop" className="font-semibold text-accent hover:underline">{t("startShopping")}</SiteLink>}>{t("noOrders")}</Empty>
          : <EcoOrderTable orders={orders.slice(0, 5)} />}
      </Panel>
    </>
  );
}
