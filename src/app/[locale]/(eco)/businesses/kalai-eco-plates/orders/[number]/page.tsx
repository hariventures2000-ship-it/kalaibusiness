import { CircleAlert, CircleCheck, Clock, FileText, Package, Truck } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Money, ProductImage, StatusBadge } from "@/components/eco/Bits";
import { CancelOrder, PayAgain } from "@/components/eco/OrderActions";
import { SiteLink } from "@/components/ui/SiteLink";
import { requireAccount } from "@/lib/auth";
import { getOrder } from "@/lib/eco/catalog";
import { orderSteps, storePath } from "@/lib/eco/types";
import { isRazorpayConfigured } from "@/lib/razorpay";

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates/orders/[number]">): Promise<Metadata> {
  const { number } = await params;
  return { title: (await getTranslations("eco.order"))("title", { number }), robots: { index: false } };
}

export default async function OrderPage({ params, searchParams }: PageProps<"/[locale]/businesses/kalai-eco-plates/orders/[number]">) {
  const { number } = await params;
  await requireAccount(storePath(`/orders/${number}`));
  const order = await getOrder(number);
  if (!order) notFound();
  const query = await searchParams;
  const [t, s, format, nonce] = await Promise.all([getTranslations("eco.order"), getTranslations("eco.status"), getFormatter(), headers().then((h) => h.get("x-nonce") ?? undefined)]);
  const when = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });
  const unpaidOnline = order.payment_method === "online" && ["pending_payment", "payment_failed"].includes(order.status);
  const cancellable = ["pending_payment", "payment_failed", "confirmed", "processing"].includes(order.status);
  const stepIndex = orderSteps.indexOf(order.status);
  const stopped = ["cancelled", "refund_initiated", "refunded", "cancellation_requested", "pending_payment", "payment_failed"].includes(order.status);
  const a = order.shipping_address;

  const banner = query.placed ? ["good", t("placed")] : query.payment === "done" ? ["good", t("paymentDone")]
    : query.payment === "pending" ? ["wait", t("paymentPending")] : query.payment === "failed" ? ["bad", t("paymentFailed")]
    : query.payment === "unavailable" ? ["bad", t("paymentUnavailable")] : query.payment === "open" && unpaidOnline ? ["wait", t("paymentOpen")] : null;

  return (
    <div className="eco-container grid gap-6 py-10 sm:py-14">
      {banner && (
        <p role="status" className={`flex items-start gap-3 rounded-2xl p-4 text-[1.02rem] font-medium ${banner[0] === "good" ? "bg-[var(--eco-sage-soft)] text-[var(--eco-forest)]" : banner[0] === "bad" ? "bg-[#fbe3df] text-[#8f2f21]" : "bg-[#fdf0d9] text-[#7a4e0f]"}`}>
          {banner[0] === "good" ? <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" /> : banner[0] === "bad" ? <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" /> : <Clock aria-hidden="true" className="mt-0.5 size-5 shrink-0" />}
          {banner[1]}
        </p>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eco-eyebrow">{t("eyebrow")}</p>
          <h1 className="eco-display mt-1 text-[clamp(1.9rem,1.4rem+2vw,2.7rem)] text-[var(--eco-forest)]">{order.number}</h1>
          <p className="mt-1 text-muted">{t("placedOn", { date: when(order.created_at) })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusBadge status={order.status}>{s(order.status)}</StatusBadge>
          <StatusBadge status={order.payment_status}>{t(`payment.${order.payment_status}`)}</StatusBadge>
        </div>
      </div>

      {unpaidOnline && (
        <section className="eco-card grid gap-3 border-[#e8c98f] bg-[#fffaf0] p-5 sm:p-6">
          <h2 className="font-semibold">{t("awaitingPayment")}</h2>
          <p className="text-muted">{order.expires_at ? t("payBy", { time: when(order.expires_at) }) : t("payPrompt")}</p>
          {isRazorpayConfigured ? <PayAgain orderId={order.id} number={order.number} nonce={nonce} /> : <p className="text-[var(--eco-red)]">{t("paymentUnavailable")}</p>}
        </section>
      )}

      {/* Progress */}
      <section aria-label={t("progress")} className="eco-card p-5 sm:p-7">
        {stopped && !unpaidOnline ? (
          <p className="font-medium">{s(`${order.status}Text`)}{order.cancel_reason && <span className="block text-sm font-normal text-muted">{t("reason", { reason: order.cancel_reason })}</span>}</p>
        ) : (
          <ol className="grid gap-4 sm:grid-cols-6 sm:gap-2">
            {orderSteps.map((step, index) => {
              const done = stepIndex >= index && !unpaidOnline;
              const reached = order.history.find((h) => h.status === step);
              return (
                <li key={step} className="flex items-center gap-3 sm:flex-col sm:items-start sm:gap-2">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-full ${done ? "bg-[var(--eco-forest)] text-white" : "bg-[var(--eco-sage-soft)] text-[var(--eco-forest)]"}`}>
                    {done ? <CircleCheck aria-hidden="true" className="size-5" /> : index + 1}
                  </span>
                  <span>
                    <span className={`block text-[0.95rem] ${done ? "font-semibold" : "text-muted"}`}>{s(step)}</span>
                    {reached && <span className="block text-xs text-muted">{when(reached.created_at)}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-6">
          {(order.courier || order.tracking_number || order.estimated_delivery) && (
            <section className="eco-card grid gap-2 p-5 sm:p-6">
              <h2 className="flex items-center gap-2 font-semibold"><Truck aria-hidden="true" className="size-5 text-[var(--eco-forest)]" /> {t("shipment")}</h2>
              {order.courier && <p>{t("courier", { name: order.courier })}</p>}
              {order.tracking_number && <p>{t("trackingNumber", { number: order.tracking_number })}</p>}
              {order.estimated_delivery && <p>{t("eta", { date: format.dateTime(new Date(`${order.estimated_delivery}T12:00:00+05:30`), { dateStyle: "medium" }) })}</p>}
              {order.tracking_url && <a href={order.tracking_url} target="_blank" rel="noopener noreferrer" className="eco-btn eco-btn-outline eco-btn-sm mt-1 w-fit">{t("trackWithCourier")}</a>}
              <p className="text-sm text-muted">{t("trackingNote")}</p>
            </section>
          )}
          <section className="eco-card p-5 sm:p-6">
            <h2 className="mb-2 flex items-center gap-2 font-semibold"><Package aria-hidden="true" className="size-5 text-[var(--eco-forest)]" /> {t("items")}</h2>
            <ul className="divide-y divide-[var(--line)]">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-3">
                  <span className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-[var(--eco-beige)]"><ProductImage path={item.image_path} alt="" sizes="4rem" /></span>
                  <span className="min-w-0 grow">
                    <span className="block font-medium">{item.product_name}</span>
                    <span className="block text-sm text-muted">{item.variant_name} · {t("qtyAt", { count: item.quantity })} <Money value={item.unit_price} /></span>
                  </span>
                  <Money value={item.line_total} className="font-semibold" />
                </li>
              ))}
            </ul>
            {order.status === "delivered" && <p className="mt-3 text-sm text-muted">{t("reviewPrompt")}</p>}
          </section>
          <section className="eco-card p-5 sm:p-6">
            <h2 className="mb-3 font-semibold">{t("history")}</h2>
            <ol className="grid gap-3 border-l-2 border-[var(--eco-sage-soft)] pl-4">
              {[...order.history].reverse().map((entry, index) => (
                <li key={index}>
                  <p className="font-medium">{s(entry.status)}</p>
                  <p className="text-sm text-muted">{when(entry.created_at)}{entry.note && ` · ${entry.note}`}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="grid content-start gap-6">
          <section className="eco-card p-5 sm:p-6">
            <h2 className="mb-3 font-semibold">{t("summary")}</h2>
            <dl className="grid gap-2">
              <div className="flex justify-between gap-4"><dt className="text-muted">{t("subtotal")}</dt><dd><Money value={order.subtotal} /></dd></div>
              {order.discount > 0 && <div className="flex justify-between gap-4"><dt className="text-muted">{t("discount")}{order.coupon_code && ` (${order.coupon_code})`}</dt><dd>−<Money value={order.discount} /></dd></div>}
              {!order.prices_include_gst && <div className="flex justify-between gap-4"><dt className="text-muted">{t("gst")}</dt><dd><Money value={order.tax_total} /></dd></div>}
              <div className="flex justify-between gap-4"><dt className="text-muted">{t("shipping")}</dt><dd>{order.shipping ? <Money value={order.shipping} /> : t("free")}</dd></div>
              <div className="mt-1 flex justify-between gap-4 border-t border-[var(--line)] pt-3 text-lg font-semibold"><dt>{t("total")}</dt><dd><Money value={order.total} /></dd></div>
              {order.prices_include_gst && order.tax_total > 0 && <p className="text-sm text-muted">{t("includesGst")} <Money value={order.tax_total} /></p>}
              <p className="text-sm text-muted">{t(["paid", "partially_refunded", "refunded"].includes(order.payment_status)
                ? (order.payment_method === "cod" ? "paidCod" : "paidOnline")
                : (order.payment_method === "cod" ? "payCod" : "payOnline"))}</p>
              {order.refunds.map((refund, index) => <p key={index} className="text-sm">{t("refund", { status: refund.status })} <Money value={refund.amount} /></p>)}
            </dl>
            {order.invoice_number && (
              <SiteLink href={storePath(`/orders/${order.number}/invoice`)} className="eco-btn eco-btn-outline eco-btn-sm mt-4 w-full"><FileText aria-hidden="true" className="size-4" /> {t("invoice")}</SiteLink>
            )}
          </section>
          <section className="eco-card p-5 sm:p-6">
            <h2 className="mb-2 font-semibold">{t("deliverTo")}</h2>
            <address className="text-[0.95rem] text-muted not-italic">
              <span className="font-medium text-[var(--fg)]">{a.full_name}</span><br />
              {a.line1}{a.line2 && <>, {a.line2}</>}<br />{a.city}{a.district && `, ${a.district}`}<br />{a.state} {a.postal_code}<br />{a.phone}
            </address>
          </section>
          {cancellable && <CancelOrder orderId={order.id} paid={order.payment_status === "paid"} />}
          <SiteLink href="/dashboard/eco-plates/orders" className="text-sm text-[var(--eco-forest)] underline underline-offset-4">{t("allOrders")}</SiteLink>
        </aside>
      </div>
    </div>
  );
}
