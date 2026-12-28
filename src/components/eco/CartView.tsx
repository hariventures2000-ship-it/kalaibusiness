"use client";

import { ArrowRight, LoaderCircle, MapPin, ShoppingBag, Tag, Trash2, TriangleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition, type ReactNode } from "react";
import { SiteLink } from "@/components/ui/SiteLink";
import { useMoney } from "@/components/booking/use-money";
import { storePath, type Quote } from "@/lib/eco/types";
import { ProductImage } from "./Bits";
import { useCart } from "./CartProvider";
import { QuantityStepper } from "./VariantPicker";

/** Subtotal, discount, GST, shipping and total, exactly as the database priced them. */
export function Totals({ quote, children }: { quote: Quote; children?: ReactNode }) {
  const t = useTranslations("eco.cart");
  const money = useMoney();
  const row = "flex items-baseline justify-between gap-4";
  return (
    <dl className="grid gap-2.5">
      <div className={row}><dt className="text-muted">{t("subtotal")}</dt><dd>{money(quote.subtotal)}</dd></div>
      {quote.discount > 0 && <div className={row}><dt className="text-muted">{t("discount")}{quote.coupon?.code && ` (${quote.coupon.code})`}</dt><dd className="text-[var(--eco-forest)]">−{money(quote.discount)}</dd></div>}
      {!quote.prices_include_gst && <div className={row}><dt className="text-muted">{t("gst")}</dt><dd>{money(quote.tax_total)}</dd></div>}
      <div className={row}>
        <dt className="text-muted">{t("shipping")}</dt>
        <dd>{quote.lines.length === 0 ? "—" : quote.shipping === 0 ? <span className="font-medium text-[var(--eco-forest)]">{t("free")}</span> : money(quote.shipping)}</dd>
      </div>
      <div className={`${row} mt-1 border-t border-[var(--line)] pt-3 text-[1.15rem] font-semibold`}><dt>{t("total")}</dt><dd>{money(quote.total)}</dd></div>
      {quote.prices_include_gst && quote.tax_total > 0 && <p className="text-sm text-muted">{t("includesGst", { amount: money(quote.tax_total) })}</p>}
      {children}
    </dl>
  );
}

export function CartView() {
  const t = useTranslations("eco.cart");
  const errors = useTranslations("errors");
  const locale = useLocale();
  const money = useMoney();
  const cart = useCart();
  const { quote } = cart;
  const [code, setCode] = useState(cart.coupon);
  const [pin, setPin] = useState(cart.pincode);
  const [working, start] = useTransition();
  const lines = quote.lines;
  const blocked = quote.issues.length > 0;
  const toFree = quote.free_shipping_threshold !== null && quote.shipping > 0 ? quote.free_shipping_threshold - (quote.subtotal - quote.discount) : 0;

  if (cart.loading && lines.length === 0) {
    return <p className="flex items-center gap-2 py-20 text-muted"><LoaderCircle aria-hidden="true" className="size-5 animate-spin" /> {t("loading")}</p>;
  }
  if (lines.length === 0) {
    return (
      <div className="eco-card grid justify-items-center gap-3 px-6 py-16 text-center">
        <ShoppingBag aria-hidden="true" className="size-12 text-[var(--eco-sage)]" strokeWidth={1.3} />
        <h2 className="eco-display text-2xl text-[var(--eco-forest)]">{t("emptyTitle")}</h2>
        <p className="max-w-md text-muted">{t("emptyText")}</p>
        <SiteLink href={storePath("/shop")} className="eco-btn eco-btn-primary mt-2">{t("startShopping")}</SiteLink>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start">
      <section aria-label={t("items")} className="eco-card divide-y divide-[var(--line)]">
        {lines.map((line) => {
          const name = (locale === "ta" && line.product_name_ta) || line.product_name || t("unavailableItem");
          const max = Math.min(line.stock, line.max_quantity ?? 10000);
          return (
            <article key={line.variant_id} className="flex gap-4 p-4 sm:p-5">
              <div className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-[var(--eco-beige)] sm:size-28">
                <ProductImage path={line.image_path} alt="" sizes="7rem" />
              </div>
              <div className="grid min-w-0 grow gap-2">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <div className="min-w-0">
                    <h3 className="font-semibold">{line.slug ? <SiteLink href={storePath(`/product/${line.slug}`)} className="hover:underline">{name}</SiteLink> : name}</h3>
                    {line.variant_name && <p className="text-sm text-muted">{line.variant_name}</p>}
                    {line.unit_price !== null && <p className="text-sm text-muted">{t("each", { price: money(line.unit_price) })}</p>}
                  </div>
                  {line.issue === null && <p className="font-semibold">{money(line.line_total ?? 0)}</p>}
                </div>
                {line.issue && (
                  <p role="alert" className="flex items-start gap-1.5 text-[0.93rem] font-medium text-[var(--eco-red)]">
                    <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    {line.issue === "OUT_OF_STOCK" && line.stock > 0 ? t("onlyLeft", { count: line.stock }) : errors(line.issue)}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  {line.issue !== "UNAVAILABLE" && max > 0 && (
                    <QuantityStepper
                      value={line.quantity}
                      min={line.min_quantity ?? 1}
                      max={Math.max(max, line.min_quantity ?? 1)}
                      label={t("quantityFor", { name })}
                      disabled={working}
                      onChange={(value) => start(async () => void (await cart.setQuantity(line.variant_id, value)))}
                    />
                  )}
                  <button type="button" disabled={working} onClick={() => start(async () => void (await cart.setQuantity(line.variant_id, 0)))}
                    className="eco-btn eco-btn-ghost eco-btn-sm !text-[var(--eco-red)]">
                    <Trash2 aria-hidden="true" className="size-4" /> {t("remove")}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
          <SiteLink href={storePath("/shop")} className="eco-btn eco-btn-ghost eco-btn-sm">{t("continue")}</SiteLink>
          <button type="button" disabled={working} onClick={() => start(() => cart.clear())} className="eco-btn eco-btn-danger eco-btn-sm">{t("clear")}</button>
        </div>
      </section>

      <aside aria-label={t("summary")} className="grid gap-4 lg:sticky lg:top-24">
        <div className="eco-card grid gap-5 p-5 sm:p-6">
          <h2 className="eco-display text-xl text-[var(--eco-forest)]">{t("summary")}</h2>
          <form onSubmit={(event) => { event.preventDefault(); start(() => cart.applyCoupon(code)); }} className="grid gap-1.5">
            <label htmlFor="eco-coupon" className="flex items-center gap-1.5 text-sm font-medium"><Tag aria-hidden="true" className="size-4" /> {t("coupon")}</label>
            <div className="flex gap-2">
              <input id="eco-coupon" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} maxLength={30} autoComplete="off" className="eco-field !min-h-10 uppercase" />
              <button type="submit" disabled={working} className="eco-btn eco-btn-outline eco-btn-sm">{t("apply")}</button>
            </div>
            {cart.coupon && quote.coupon?.error && <p className="text-sm text-[var(--eco-red)]">{errors(errors.has(quote.coupon.error) ? quote.coupon.error : "COUPON_INVALID")}</p>}
            {cart.coupon && quote.coupon && !quote.coupon.error && <p className="text-sm text-[var(--eco-forest)]">{t("couponOk", { code: quote.coupon.code })}</p>}
          </form>
          <form onSubmit={(event) => { event.preventDefault(); start(() => cart.checkPincode(pin)); }} className="grid gap-1.5">
            <label htmlFor="eco-pin" className="flex items-center gap-1.5 text-sm font-medium"><MapPin aria-hidden="true" className="size-4" /> {t("pincode")}</label>
            <div className="flex gap-2">
              <input id="eco-pin" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="postal-code" className="eco-field !min-h-10" />
              <button type="submit" disabled={working || pin.length !== 6} className="eco-btn eco-btn-outline eco-btn-sm">{t("check")}</button>
            </div>
            {cart.pincode && (quote.deliverable
              ? <p className="text-sm text-[var(--eco-forest)]">{t("deliverable", { days: quote.delivery_days })}{quote.cod_available ? ` ${t("codAvailable")}` : ""}</p>
              : <p className="text-sm text-[var(--eco-red)]">{t("notDeliverable")}</p>)}
          </form>
          <Totals quote={quote} />
          {toFree > 0 && <p className="rounded-xl bg-[var(--eco-sage-soft)] px-3 py-2 text-sm text-[var(--eco-forest)]">{t("toFreeShipping", { amount: money(toFree) })}</p>}
          {blocked && <p role="alert" className="text-sm font-medium text-[var(--eco-red)]">{t("fixItems")}</p>}
          <SiteLink href={storePath("/checkout")} aria-disabled={blocked || working} className={`eco-btn eco-btn-primary w-full ${blocked ? "pointer-events-none opacity-55" : ""}`}>
            {t("checkout")} <ArrowRight aria-hidden="true" className="size-4" />
          </SiteLink>
          {!cart.signedIn && <p className="text-center text-sm text-muted">{t("signInAtCheckout")}</p>}
        </div>
      </aside>
    </div>
  );
}
