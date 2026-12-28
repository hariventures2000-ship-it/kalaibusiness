import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Money } from "@/components/eco/Bits";
import { PrintButton } from "@/components/eco/OrderActions";
import { SiteLink } from "@/components/ui/SiteLink";
import { requireAccount } from "@/lib/auth";
import { getCompany } from "@/lib/content";
import { getOrder, getStoreSettings } from "@/lib/eco/catalog";
import { storePath } from "@/lib/eco/types";

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates/orders/[number]/invoice">): Promise<Metadata> {
  const { number } = await params;
  return { title: (await getTranslations("eco.invoice"))("title", { number }), robots: { index: false } };
}

const round = (value: number) => Math.round(value * 100) / 100;

/** A tax invoice built from the order's own snapshot. Print it, or save it as PDF from the print window. */
export default async function InvoicePage({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates/orders/[number]/invoice">) {
  const { number } = await params;
  await requireAccount(storePath(`/orders/${number}/invoice`));
  const [order, settings, company, t, format] = await Promise.all([getOrder(number), getStoreSettings(), getCompany(), getTranslations("eco.invoice"), getFormatter()]);
  if (!order || !order.invoice_number) notFound();
  const a = order.shipping_address;
  // Same state as the seller: CGST and SGST in halves. Another state: IGST.
  const intra = a.state.trim().toLowerCase() === settings.seller_state.trim().toLowerCase();
  const byRate = new Map<number, { taxable: number; tax: number }>();
  for (const item of order.items) {
    const entry = byRate.get(item.gst_rate) ?? { taxable: 0, tax: 0 };
    entry.taxable = round(entry.taxable + item.taxable_amount);
    entry.tax = round(entry.tax + item.tax_amount);
    byRate.set(item.gst_rate, entry);
  }
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium" });

  return (
    <div className="eco-container py-8 print:w-full print:py-0">
      <div className="eco-no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <SiteLink href={storePath(`/orders/${order.number}`)} className="text-[var(--eco-forest)] underline underline-offset-4">{t("back")}</SiteLink>
        <PrintButton label={t("print")} />
      </div>
      <article className="mx-auto max-w-4xl rounded-2xl border border-[var(--line)] bg-white p-6 text-[0.95rem] sm:p-10 print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-[var(--line)] pb-6">
          <div>
            <p className="eco-display text-2xl text-[var(--eco-forest)]">{settings.legal_name || "Kalai Eco Plates"}</p>
            <p className="text-muted">{t("unit")}</p>
            {(settings.business_address || company.address) && <p className="mt-2 max-w-xs whitespace-pre-line">{settings.business_address || company.address}</p>}
            {settings.gstin && <p className="mt-1 font-medium">GSTIN: {settings.gstin}</p>}
            {(settings.support_email || company.email) && <p>{settings.support_email || company.email}</p>}
          </div>
          <div className="text-right">
            <h1 className="text-xl font-bold tracking-wide uppercase">{settings.gstin ? t("taxInvoice") : t("invoice")}</h1>
            <dl className="mt-2 grid grid-cols-[auto_auto] justify-end gap-x-3 gap-y-0.5">
              <dt className="text-muted">{t("number")}</dt><dd className="font-medium">{order.invoice_number}</dd>
              <dt className="text-muted">{t("date")}</dt><dd>{date(order.invoiced_at ?? order.created_at)}</dd>
              <dt className="text-muted">{t("order")}</dt><dd>{order.number}</dd>
              <dt className="text-muted">{t("placeOfSupply")}</dt><dd>{a.state}</dd>
            </dl>
          </div>
        </header>

        <section className="grid gap-6 border-b border-[var(--line)] py-6 sm:grid-cols-2">
          <div>
            <h2 className="mb-1 text-sm font-semibold tracking-wide text-muted uppercase">{t("billTo")}</h2>
            <p className="font-medium">{a.full_name}</p>
            {order.contact_email && <p>{order.contact_email}</p>}
            <p>{order.contact_phone ?? a.phone}</p>
          </div>
          <div>
            <h2 className="mb-1 text-sm font-semibold tracking-wide text-muted uppercase">{t("shipTo")}</h2>
            <address className="not-italic">{a.full_name}<br />{a.line1}{a.line2 && `, ${a.line2}`}<br />{a.city}{a.district && `, ${a.district}`}, {a.state} {a.postal_code}<br />{a.country}</address>
          </div>
        </section>

        <div className="overflow-x-auto py-6">
          <table className="w-full min-w-[40rem] text-left">
            <thead className="border-b border-[var(--line)] text-sm text-muted">
              <tr>
                <th className="py-2 pr-2 font-medium">#</th><th className="py-2 pr-2 font-medium">{t("item")}</th><th className="py-2 pr-2 font-medium">HSN</th>
                <th className="py-2 pr-2 text-right font-medium">{t("qty")}</th><th className="py-2 pr-2 text-right font-medium">{t("rate")}</th>
                <th className="py-2 pr-2 text-right font-medium">{t("taxable")}</th><th className="py-2 pr-2 text-right font-medium">GST</th><th className="py-2 text-right font-medium">{t("amount")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {order.items.map((item, index) => (
                <tr key={item.id} className="align-top">
                  <td className="py-2.5 pr-2">{index + 1}</td>
                  <td className="py-2.5 pr-2"><span className="font-medium">{item.product_name}</span><span className="block text-sm text-muted">{item.variant_name} · {item.sku}</span>
                    {item.discount > 0 && <span className="block text-sm text-muted">{t("lineDiscount")} <Money value={item.discount} /></span>}</td>
                  <td className="py-2.5 pr-2">{item.hsn_code ?? "—"}</td>
                  <td className="py-2.5 pr-2 text-right">{item.quantity}</td>
                  <td className="py-2.5 pr-2 text-right"><Money value={item.unit_price} /></td>
                  <td className="py-2.5 pr-2 text-right"><Money value={item.taxable_amount} /></td>
                  <td className="py-2.5 pr-2 text-right">{item.gst_rate}%<span className="block text-sm text-muted"><Money value={item.tax_amount} /></span></td>
                  <td className="py-2.5 text-right"><Money value={item.line_total} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="grid gap-6 border-t border-[var(--line)] pt-6 sm:grid-cols-2">
          <div>
            <h2 className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">{t("taxSummary")}</h2>
            <table className="w-full text-sm">
              <thead className="text-muted"><tr><th className="py-1 text-left font-medium">{t("rateHead")}</th><th className="py-1 text-right font-medium">{t("taxable")}</th>
                {intra ? <><th className="py-1 text-right font-medium">CGST</th><th className="py-1 text-right font-medium">SGST</th></> : <th className="py-1 text-right font-medium">IGST</th>}</tr></thead>
              <tbody>
                {[...byRate.entries()].sort(([x], [y]) => x - y).map(([rate, entry]) => (
                  <tr key={rate}>
                    <td className="py-1">{rate}%</td><td className="py-1 text-right"><Money value={entry.taxable} /></td>
                    {intra ? <><td className="py-1 text-right"><Money value={round(entry.tax / 2)} /></td><td className="py-1 text-right"><Money value={round(entry.tax - round(entry.tax / 2))} /></td></>
                      : <td className="py-1 text-right"><Money value={entry.tax} /></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="grid content-start gap-1.5">
            <div className="flex justify-between gap-4"><dt className="text-muted">{t("taxableTotal")}</dt><dd><Money value={round(order.items.reduce((sum, item) => sum + item.taxable_amount, 0))} /></dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">{t("gstTotal")}</dt><dd><Money value={order.tax_total} /></dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">{t("shipping")}</dt><dd><Money value={order.shipping} /></dd></div>
            <div className="mt-1 flex justify-between gap-4 border-t border-[var(--line)] pt-2 text-lg font-bold"><dt>{t("total")}</dt><dd><Money value={order.total} /></dd></div>
            <p className="text-sm text-muted">{t(order.payment_method === "cod" ? "paymentCod" : "paymentOnline")} · {t(`status.${order.payment_status}`)}</p>
          </dl>
        </section>
        <footer className="mt-8 border-t border-[var(--line)] pt-4 text-sm text-muted">
          <p>{t("footer")}</p>
          {!settings.gstin && <p className="mt-1">{t("noGstin")}</p>}
        </footer>
      </article>
    </div>
  );
}
