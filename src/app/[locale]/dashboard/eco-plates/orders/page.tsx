import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EcoOrderTable } from "@/components/account/EcoOrderTable";
import { Empty, PageTitle, Panel } from "@/components/account/Panel";
import { FilterTabs } from "@/components/account/Widgets";
import { SiteLink } from "@/components/ui/SiteLink";
import { requireAccount } from "@/lib/auth";
import { getOrders } from "@/lib/eco/catalog";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("eco.account"))("ordersTitle") };
}

const groups: Record<string, string[]> = {
  active: ["confirmed", "processing", "packed", "shipped", "out_for_delivery", "cancellation_requested"],
  unpaid: ["pending_payment", "payment_failed"],
  delivered: ["delivered"],
  cancelled: ["cancelled", "refund_initiated", "refunded"],
};

export default async function EcoOrdersPage({ searchParams }: PageProps<"/[locale]/dashboard/eco-plates/orders">) {
  const { profile } = await requireAccount("/dashboard/eco-plates/orders");
  const t = await getTranslations("eco.account");
  const raw = (await searchParams).group;
  const group = typeof raw === "string" && raw in groups ? raw : "all";
  const all = await getOrders(profile.id, { limit: 200 });
  const shown = group === "all" ? all : all.filter((order) => groups[group].includes(order.status));
  return (
    <>
      <PageTitle title={t("ordersTitle")} text={t("ordersText")} />
      <div className="mb-5">
        <FilterTabs label={t("filter")} current={group} path="/dashboard/eco-plates/orders"
          options={[{ value: "all", label: t("groups.all"), count: all.length },
            ...Object.keys(groups).map((key) => ({ value: key, label: t(`groups.${key}`), count: all.filter((o) => groups[key].includes(o.status)).length }))]} />
      </div>
      <Panel>
        {shown.length === 0
          ? <Empty action={<SiteLink href="/businesses/kalai-eco-plates/shop" className="font-semibold text-accent hover:underline">{t("startShopping")}</SiteLink>}>{t("noOrders")}</Empty>
          : <EcoOrderTable orders={shown} />}
      </Panel>
    </>
  );
}
