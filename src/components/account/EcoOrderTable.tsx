import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import type { OrderSummary } from "@/lib/eco/types";
import { formatMoney } from "@/lib/money";
import { SiteLink } from "../ui/SiteLink";
import { StatusPill } from "./Panel";

const pill: Record<string, string> = {
  pending_payment: "awaiting_payment", payment_failed: "payment_failed", confirmed: "confirmed", processing: "in_progress", packed: "in_progress",
  shipped: "driver_en_route", out_for_delivery: "driver_en_route", delivered: "trip_completed", cancellation_requested: "cancellation_requested",
  cancelled: "cancelled", refund_initiated: "refund_pending", refunded: "refunded",
};

/** The customer's orders with what was paid and how. Each opens the order page. */
export async function EcoOrderTable({ orders }: { orders: OrderSummary[] }) {
  const [t, s, format, locale] = await Promise.all([getTranslations("eco.account"), getTranslations("eco.status"), getFormatter(), getLocale()]);
  return (
    <ul className="divide-y divide-line">
      {orders.map((order) => (
        <li key={order.id}>
          <SiteLink href={`/businesses/kalai-eco-plates/orders/${order.number}`} className="-mx-2 flex flex-wrap items-center justify-between gap-3 rounded-xl px-2 py-3.5 hover:bg-white/5">
            <span className="min-w-0">
              <span className="block font-semibold">{order.number}</span>
              <span className="block text-sm text-muted">
                {format.dateTime(new Date(order.created_at), { dateStyle: "medium" })} · {t("items", { count: order.item_count })} · {t(order.payment_method === "cod" ? "cod" : "online")} · {t(`paymentStatus.${order.payment_status}`)}
              </span>
            </span>
            <span className="flex items-center gap-3">
              <span className="font-semibold tabular-nums">{formatMoney(locale, order.total)}</span>
              <StatusPill status={pill[order.status] ?? "pending"}>{s(order.status)}</StatusPill>
            </span>
          </SiteLink>
        </li>
      ))}
    </ul>
  );
}
