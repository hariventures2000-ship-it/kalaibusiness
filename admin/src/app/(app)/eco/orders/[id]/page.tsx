import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { refundOrder, saveShipment, setOrderStatus } from "@/actions/eco";
import { Form, Input } from "@/components/Form";
import { PrintButton } from "@/components/PrintButton";
import { Details, PageTitle, Panel, Pill, Table } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { isUuid, need } from "@/lib/data";
import { addressLines, nextStatuses, orderTone, type OrderStatus, type ShippingAddress } from "@/lib/eco";
import { isRazorpayConfigured } from "@/lib/razorpay";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

interface Order {
  id: string; number: string; customer_id: string; status: OrderStatus; payment_method: "online" | "cod"; payment_status: string;
  subtotal: number; discount: number; shipping: number; tax_total: number; total: number; prices_include_gst: boolean;
  coupon_code: string | null; shipping_address: ShippingAddress; contact_email: string | null; contact_phone: string | null; notes: string | null;
  expires_at: string | null; courier: string | null; tracking_number: string | null; tracking_url: string | null; estimated_delivery: string | null;
  shipped_at: string | null; delivered_at: string | null; cancel_reason: string | null; invoice_number: string | null; invoiced_at: string | null; created_at: string;
}
interface Item { id: string; product_id: string | null; product_name: string; variant_name: string; sku: string; hsn_code: string | null; unit_price: number; quantity: number; gst_rate: number; discount: number; taxable_amount: number; tax_amount: number; line_total: number }

export async function generateMetadata({ params }: PageProps<"/eco/orders/[id]">) {
  const { id } = await params;
  if (!isUuid(id)) return {};
  const { data } = await (await createClient()).from("eco_orders").select("number").eq("id", id).maybeSingle();
  return { title: data ? (await getTranslations("eco.order"))("title", { number: data.number }) : undefined };
}

export default async function EcoOrder({ params }: PageProps<"/eco/orders/[id]">) {
  await requireOwner();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [t, show, supabase] = await Promise.all([getTranslations("eco"), getShow(), createClient()]);
  const [{ data: found }, items, history, payments, refunds, settings] = await Promise.all([
    supabase.from("eco_orders").select("*").eq("id", id).maybeSingle(),
    supabase.from("eco_order_items").select("*").eq("order_id", id).order("product_name"),
    supabase.from("eco_order_status_history").select("id, status, note, created_at").eq("order_id", id).order("created_at"),
    supabase.from("eco_payments").select("id, provider_order_id, provider_payment_id, amount, status, failure_reason, paid_at, created_at").eq("order_id", id).order("created_at"),
    supabase.from("eco_refunds").select("id, amount, reason, status, failure_reason, created_at").eq("order_id", id).order("created_at"),
    supabase.from("eco_store_settings").select("legal_name, gstin, business_address, seller_state").eq("id", true).maybeSingle(),
  ]);
  if (!found) notFound();
  const order = found as Order;
  const lines = need(items) as Item[];
  const paid = need(payments).filter((payment) => payment.status === "paid").reduce((sum, payment) => sum + Number(payment.amount), 0);
  const refunded = need(refunds).filter((refund) => refund.status !== "failed").reduce((sum, refund) => sum + Number(refund.amount), 0);
  const refundable = order.payment_method === "online" && ["paid", "partially_refunded"].includes(order.payment_status) ? Math.max(0, paid - refunded) : 0;
  const moves = nextStatuses[order.status];
  const address = order.shipping_address;
  const seller = settings.data;
  const interstate = Boolean(seller && address?.state && address.state.trim().toLowerCase() !== seller.seller_state.trim().toLowerCase());

  return (
    <>
      <PageTitle
        title={t("order.title", { number: order.number })}
        text={<>{show.time(order.created_at)} · <Pill status={orderTone[order.status]}>{t(`status.${order.status}`)}</Pill></>}
        action={<><PrintButton label={t("order.print")} /><Link href="/eco/orders" className="button button-quiet no-print">{t("order.back")}</Link></>}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid min-w-0 content-start gap-6">
          {/* Printable invoice. */}
          <Panel title={order.invoice_number ? t("order.invoiceTitle", { number: order.invoice_number }) : t("order.itemsTitle")}>
            {seller && order.invoice_number && (
              <div className="mb-4 grid gap-4 text-sm sm:grid-cols-2">
                <div><p className="font-semibold">{seller.legal_name || "Kalai Eco Plates"}</p>{seller.business_address && <p className="whitespace-pre-line text-muted">{seller.business_address}</p>}{seller.gstin && <p>GSTIN {seller.gstin}</p>}</div>
                <div className="sm:text-right"><p>{t("order.invoiceDate", { date: show.date(order.invoiced_at ?? order.created_at) })}</p><p>{t("order.placeOfSupply", { state: address?.state ?? "" })}</p></div>
              </div>
            )}
            <Table head={[t("order.item"), t("order.qty"), t("order.unit"), t("order.taxable"), t("order.gst"), t("order.lineTotal")]}>
              {lines.map((line) => (
                <tr key={line.id}>
                  <td>{line.product_id ? <Link href={`/eco/products/${line.product_id}`} className="link">{line.product_name}</Link> : line.product_name}
                    <span className="block text-sm text-muted">{line.variant_name} · {line.sku}{line.hsn_code ? ` · HSN ${line.hsn_code}` : ""}</span></td>
                  <td className="tabular-nums">{line.quantity}</td>
                  <td className="tabular-nums">{show.money(line.unit_price)}{Number(line.discount) > 0 && <span className="block text-sm text-muted">−{show.money(line.discount)}</span>}</td>
                  <td className="tabular-nums">{show.money(line.taxable_amount)}</td>
                  <td className="tabular-nums">{show.money(line.tax_amount)}<span className="block text-sm text-muted">{Number(line.gst_rate)}%{Number(line.gst_rate) > 0 ? ` · ${interstate ? "IGST" : "CGST+SGST"}` : ""}</span></td>
                  <td className="font-semibold tabular-nums">{show.money(line.line_total)}</td>
                </tr>
              ))}
            </Table>
            <dl className="mt-4 ml-auto grid max-w-sm gap-1.5 tabular-nums">
              {[
                [t("order.subtotal"), show.money(order.subtotal)],
                Number(order.discount) > 0 && [order.coupon_code ? t("order.discountCode", { code: order.coupon_code }) : t("order.discount"), `−${show.money(order.discount)}`],
                [t("order.shipping"), Number(order.shipping) > 0 ? show.money(order.shipping) : t("order.free")],
                [order.prices_include_gst ? t("order.gstIncluded") : t("order.gst"), show.money(order.tax_total)],
              ].filter((row): row is [string, string] => Boolean(row)).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-6"><dt className="text-muted">{label}</dt><dd>{value}</dd></div>
              ))}
              <div className="flex justify-between gap-6 border-t border-line pt-2 text-lg font-semibold"><dt>{t("order.total")}</dt><dd>{show.money(order.total)}</dd></div>
            </dl>
          </Panel>

          <Panel title={t("order.history")} className="no-print">
            <ol className="grid gap-3">
              {need(history).map((row) => (
                <li key={row.id} className="flex flex-wrap items-start justify-between gap-3">
                  <span><Pill status={orderTone[row.status]}>{t(`status.${row.status}`)}</Pill>{row.note && <span className="mt-1 block text-muted">{row.note}</span>}</span>
                  <span className="text-sm text-muted">{show.time(row.created_at)}</span>
                </li>
              ))}
            </ol>
          </Panel>

          <Panel title={t("order.payments")} className="no-print">
            <Details rows={[
              [t("order.method"), t(order.payment_method === "cod" ? "order.cod" : "order.online")],
              [t("order.payment"), <Pill key="p" status={orderTone[order.payment_status] ?? order.payment_status}>{t(`payment.${order.payment_status}`)}</Pill>],
              [t("order.paid"), paid ? show.money(paid) : null],
              [t("order.refunded"), refunded ? show.money(refunded) : null],
              [t("order.expires"), order.status === "pending_payment" && order.expires_at ? show.time(order.expires_at) : null],
            ]} />
            {need(payments).length > 0 && (
              <ul className="mt-4 grid gap-2 text-sm">
                {need(payments).map((payment) => (
                  <li key={payment.id} className="rounded-xl border border-line p-3">
                    <span className="flex flex-wrap justify-between gap-2"><span className="font-mono">{payment.provider_payment_id ?? payment.provider_order_id}</span><Pill status={payment.status}>{t(`attempt.${payment.status}`)}</Pill></span>
                    <span className="block text-muted">{show.money(payment.amount)} · {show.time(payment.paid_at ?? payment.created_at)}{payment.failure_reason ? ` · ${payment.failure_reason}` : ""}</span>
                  </li>
                ))}
              </ul>
            )}
            {need(refunds).length > 0 && (
              <ul className="mt-4 grid gap-2 text-sm">
                {need(refunds).map((refund) => (
                  <li key={refund.id} className="rounded-xl border border-line p-3">
                    <span className="flex flex-wrap justify-between gap-2"><span>{t("order.refundOf", { amount: show.money(refund.amount) })}</span><Pill status={refund.status}>{t(`refund.${refund.status}`)}</Pill></span>
                    <span className="block text-muted">{show.time(refund.created_at)}{refund.reason ? ` · ${refund.reason}` : ""}{refund.failure_reason ? ` · ${refund.failure_reason}` : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="grid min-w-0 content-start gap-6">
          <Panel title={t("order.customer")}>
            <Details rows={[
              [t("order.name"), address?.full_name],
              [t("order.phone"), order.contact_phone || address?.phone],
              [t("order.email"), order.contact_email],
              [t("order.address"), <span key="a" className="whitespace-pre-line">{addressLines(address).join("\n")}</span>],
              [t("order.notes"), order.notes],
            ]} />
            <Link href={`/customers/${order.customer_id}`} className="link no-print mt-3 inline-block">{t("order.openCustomer")}</Link>
          </Panel>

          {moves.length > 0 && (
            <Panel title={t("order.changeStatus")} className="no-print">
              {order.status === "cancellation_requested" && <p className="mb-3 rounded-xl border border-[#ffb86b]/40 bg-[#ffb86b]/10 px-3 py-2 text-[#ffcf99]">{t("order.cancelAsked")}{order.cancel_reason ? ` “${order.cancel_reason}”` : ""}</p>}
              <div className="grid gap-4">
                {moves.map((next) => (
                  <Form key={next} action={setOrderStatus} submit={t(`order.moveTo.${next}`)} tone={next === "cancelled" ? "danger" : "main"} className="grid gap-3 rounded-xl border border-line p-3">
                    <input type="hidden" name="id" value={order.id} />
                    <input type="hidden" name="status" value={next} />
                    <Input label={next === "cancelled" ? t("order.cancelReason") : t("order.note")} name="note" maxLength={300} hint={next === "cancelled" ? t("order.cancelHint") : t("order.noteHint")} />
                  </Form>
                ))}
              </div>
            </Panel>
          )}

          {!["cancelled", "refunded", "pending_payment", "payment_failed"].includes(order.status) && (
            <Panel title={t("order.shipment")} className="no-print">
              <Form action={saveShipment} submit={t("order.saveShipment")} className="grid gap-3">
                <input type="hidden" name="id" value={order.id} />
                <Input label={t("order.courier")} name="courier" maxLength={80} defaultValue={order.courier ?? ""} />
                <Input label={t("order.trackingNumber")} name="tracking_number" maxLength={60} defaultValue={order.tracking_number ?? ""} />
                <Input label={t("order.trackingUrl")} name="tracking_url" type="url" maxLength={300} placeholder="https://" defaultValue={order.tracking_url ?? ""} />
                <Input label={t("order.estimated")} name="estimated_delivery" type="date" defaultValue={order.estimated_delivery ?? ""} />
              </Form>
              <p className="mt-2 text-sm text-muted">{t("order.shipmentHint")}</p>
            </Panel>
          )}

          {refundable > 0 && (
            <Panel title={t("order.refund")} className="no-print">
              {isRazorpayConfigured ? (
                <Form action={refundOrder} submit={t("order.sendRefund")} tone="danger" className="grid gap-3">
                  <input type="hidden" name="id" value={order.id} />
                  <Input label={t("order.refundAmount")} name="amount" type="number" min={1} max={refundable} step="0.01" required defaultValue={String(refundable)} hint={t("order.refundMax", { amount: show.money(refundable) })} />
                  <Input label={t("order.refundReason")} name="reason" required maxLength={300} />
                </Form>
              ) : <p className="text-muted">{t("order.refundNotConfigured")}</p>}
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
