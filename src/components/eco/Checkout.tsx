"use client";

import { Banknote, Check, CreditCard, LoaderCircle, MapPin, Plus, ShieldCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { confirmEcoPayment, placeOrder, reportEcoPaymentFailure, startEcoPayment } from "@/actions/eco";
import { SiteLink } from "@/components/ui/SiteLink";
import { useMoney } from "@/components/booking/use-money";
import { useRouter } from "@/i18n/navigation";
import { storePath, type Address } from "@/lib/eco/types";
import { loadCheckout, type RazorpayFailure, type RazorpayResponse } from "@/lib/razorpay-browser";
import { AddressForm } from "./AddressForm";
import { ProductImage } from "./Bits";
import { useCart } from "./CartProvider";
import { Totals } from "./CartView";
import { Notice } from "./Forms";

/**
 * Opens Razorpay for an order the database already priced. Success is shown only after the
 * server has checked Razorpay's signature and asked Razorpay itself.
 */
export function usePayOrder(nonce: string | undefined) {
  const router = useRouter();
  return useCallback(async (orderId: string, number: string, onProblem: (code: string) => void) => {
    const started = await startEcoPayment(orderId);
    if (!started.ok) return onProblem(started.code);
    let Razorpay;
    try {
      Razorpay = await loadCheckout(nonce);
    } catch {
      return onProblem("PAYMENT_PROVIDER_ERROR");
    }
    const { checkout } = started;
    const page = (query: string) => router.push(`${storePath(`/orders/${number}`)}${query}`);
    const instance = new Razorpay({
      key: checkout.key,
      order_id: checkout.orderId,
      amount: checkout.amount,
      currency: checkout.currency,
      name: "Kalai Eco Plates",
      description: checkout.description,
      prefill: checkout.prefill,
      theme: { color: "#1f3d2b" },
      modal: { ondismiss: () => page("?payment=open") },
      handler: async (response: RazorpayResponse) => {
        const confirmed = await confirmEcoPayment({ orderId: response.razorpay_order_id, paymentId: response.razorpay_payment_id, signature: response.razorpay_signature });
        page(confirmed.ok ? "?payment=done" : `?payment=${confirmed.code === "PAYMENT_PENDING" ? "pending" : "failed"}`);
      },
    });
    instance.on("payment.failed", (response: RazorpayFailure) => {
      const meta = response.error?.metadata;
      if (meta?.order_id && meta.payment_id) void reportEcoPaymentFailure({ orderId: meta.order_id, paymentId: meta.payment_id });
    });
    instance.open();
  }, [nonce, router]);
}

export function Checkout({ addresses, onlineReady, nonce }: { addresses: Address[]; onlineReady: boolean; nonce?: string }) {
  const t = useTranslations("eco.checkout");
  const locale = useLocale();
  const money = useMoney();
  const cart = useCart();
  const router = useRouter();
  const pay = usePayOrder(nonce);
  const [addressId, setAddressId] = useState(addresses.find((a) => a.is_default)?.id ?? addresses[0]?.id ?? "");
  const [adding, setAdding] = useState(addresses.length === 0);
  const [chosen, setMethod] = useState<"online" | "cod" | "">("");
  const [notes, setNotes] = useState("");
  const [problem, setProblem] = useState<string>();
  const [working, start] = useTransition();
  // One id per checkout attempt, so pressing twice can never make two orders.
  const request = useRef(crypto.randomUUID());
  const address = addresses.find((a) => a.id === addressId);
  const { quote } = cart;
  const onlineAllowed = onlineReady && quote.online_available;
  const codAllowed = quote.cod_available;

  // Price the cart for the chosen delivery pincode.
  const { checkPincode } = cart;
  useEffect(() => {
    if (address) void checkPincode(address.postal_code);
  }, [address, checkPincode]);
  // The customer's choice while it is still allowed, else the first method that is.
  const method = (chosen === "online" && onlineAllowed) || (chosen === "cod" && codAllowed) ? chosen : onlineAllowed ? "online" : codAllowed ? "cod" : "";

  const submit = () => {
    setProblem(undefined);
    if (!address) return setProblem("ADDRESS_REQUIRED");
    if (!method) return setProblem("PAYMENT_METHOD_UNAVAILABLE");
    start(async () => {
      const result = await placeOrder({ request: request.current, addressId: address.id, method, coupon: cart.coupon || undefined, notes });
      if (!result.ok) {
        if (result.code === "CART_CHANGED") await cart.refresh();
        request.current = crypto.randomUUID();
        return setProblem(result.code);
      }
      await cart.refresh();
      if (result.status === "confirmed") return router.push(`${storePath(`/orders/${result.number}`)}?placed=1`);
      await pay(result.orderId, result.number, (code) => router.push(`${storePath(`/orders/${result.number}`)}?payment=${code === "PAYMENT_NOT_CONFIGURED" ? "unavailable" : "open"}`));
    });
  };

  if (!cart.loading && quote.lines.length === 0) {
    return (
      <div className="eco-card grid justify-items-center gap-3 px-6 py-16 text-center">
        <p className="eco-display text-2xl text-[var(--eco-forest)]">{t("emptyTitle")}</p>
        <p className="text-muted">{t("emptyText")}</p>
        <SiteLink href={storePath("/shop")} className="eco-btn eco-btn-primary mt-2">{t("shop")}</SiteLink>
      </div>
    );
  }

  const step = (n: number, title: string, done: boolean) => (
    <h2 className="flex items-center gap-3 text-[1.2rem] font-semibold">
      <span className={`grid size-8 place-items-center rounded-full text-sm ${done ? "bg-[var(--eco-forest)] text-white" : "bg-[var(--eco-sage-soft)] text-[var(--eco-forest)]"}`}>
        {done ? <Check aria-hidden="true" className="size-4" /> : n}
      </span>
      {title}
    </h2>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
      <div className="grid gap-5">
        {/* 1. Delivery address */}
        <section className="eco-card grid gap-4 p-5 sm:p-6">
          {step(1, t("address"), Boolean(address) && !adding)}
          {addresses.length > 0 && (
            <fieldset className="grid gap-2.5">
              <legend className="sr-only">{t("chooseAddress")}</legend>
              {addresses.map((a) => (
                <label key={a.id} className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 ${a.id === addressId ? "border-[var(--eco-forest)] bg-[var(--eco-sage-soft)]" : "border-[var(--line)] hover:border-[var(--eco-sage)]"}`}>
                  <input type="radio" name="address" value={a.id} checked={a.id === addressId} onChange={() => setAddressId(a.id)} className="mt-1 size-4 accent-[var(--eco-forest)]" />
                  <span className="min-w-0">
                    <span className="font-semibold">{a.full_name}</span> <span className="text-sm text-muted">· {a.phone}</span>
                    {a.is_default && <span className="eco-badge ml-2 bg-white text-[var(--eco-forest)]">{t("default")}</span>}
                    <span className="mt-0.5 block text-[0.95rem] text-muted">{[a.line1, a.line2, a.city, a.district, a.state, a.postal_code].filter(Boolean).join(", ")}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {adding ? (
            <div className="rounded-2xl border border-dashed border-[var(--line)] p-4 sm:p-5">
              <p className="mb-4 flex items-center gap-2 font-semibold"><MapPin aria-hidden="true" className="size-4" /> {t("newAddress")}</p>
              <AddressForm onSaved={(id) => { setAddressId(id); setAdding(false); router.refresh(); }} onCancel={addresses.length ? () => setAdding(false) : undefined} />
            </div>
          ) : (
            <button type="button" onClick={() => setAdding(true)} className="eco-btn eco-btn-outline eco-btn-sm w-fit"><Plus aria-hidden="true" className="size-4" /> {t("addAddress")}</button>
          )}
          {address && !quote.deliverable && <p role="alert" className="font-medium text-[var(--eco-red)]">{t("notDeliverable", { pincode: address.postal_code })}</p>}
        </section>

        {/* 2. Order summary */}
        <section className="eco-card grid gap-4 p-5 sm:p-6">
          {step(2, t("summary"), quote.lines.length > 0 && quote.issues.length === 0)}
          <ul className="divide-y divide-[var(--line)]">
            {quote.lines.map((line) => (
              <li key={line.variant_id} className="flex items-center gap-3 py-3">
                <span className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-[var(--eco-beige)]"><ProductImage path={line.image_path} alt="" sizes="4rem" /></span>
                <span className="min-w-0 grow">
                  <span className="block font-medium">{(locale === "ta" && line.product_name_ta) || line.product_name}</span>
                  <span className="block text-sm text-muted">{line.variant_name} · {t("qty", { count: line.quantity })}{line.gst_rate !== null && ` · GST ${line.gst_rate}%`}</span>
                  {line.issue && <span className="block text-sm font-medium text-[var(--eco-red)]">{t("lineProblem")}</span>}
                </span>
                {!line.issue && <span className="font-semibold">{money(line.line_total ?? 0)}</span>}
              </li>
            ))}
          </ul>
          {quote.issues.length > 0 && (
            <p role="alert" className="text-[var(--eco-red)]">{t("fixCart")} <SiteLink href={storePath("/cart")} className="font-semibold underline">{t("backToCart")}</SiteLink></p>
          )}
        </section>

        {/* 3. Payment */}
        <section className="eco-card grid gap-4 p-5 sm:p-6">
          {step(3, t("payment"), Boolean(method))}
          <fieldset className="grid gap-2.5">
            <legend className="sr-only">{t("payment")}</legend>
            {([
              ["online", CreditCard, t("online"), onlineAllowed ? t("onlineText") : t("onlineOff")],
              ["cod", Banknote, t("cod"), codAllowed ? t("codText") : t("codOff")],
            ] as const).map(([value, Icon, label, text]) => {
              const allowed = value === "online" ? onlineAllowed : codAllowed;
              return (
                <label key={value} className={`flex items-start gap-3 rounded-2xl border p-4 ${!allowed ? "cursor-not-allowed opacity-55" : "cursor-pointer"} ${method === value ? "border-[var(--eco-forest)] bg-[var(--eco-sage-soft)]" : "border-[var(--line)]"}`}>
                  <input type="radio" name="method" value={value} disabled={!allowed} checked={method === value} onChange={() => setMethod(value)} className="mt-1 size-4 accent-[var(--eco-forest)]" />
                  <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[var(--eco-forest)]" />
                  <span><span className="block font-semibold">{label}</span><span className="block text-[0.93rem] text-muted">{text}</span></span>
                </label>
              );
            })}
          </fieldset>
          <div>
            <label htmlFor="eco-notes" className="mb-1.5 block font-medium">{t("notes")}</label>
            <textarea id="eco-notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} rows={2} className="eco-field" placeholder={t("notesHint")} />
          </div>
        </section>
      </div>

      <aside aria-label={t("total")} className="eco-card grid gap-5 p-5 sm:p-6 lg:sticky lg:top-24">
        <h2 className="eco-display text-xl text-[var(--eco-forest)]">{t("total")}</h2>
        {cart.loading ? <p className="flex items-center gap-2 text-muted"><LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> {t("pricing")}</p> : <Totals quote={quote} />}
        {quote.deliverable && address && <p className="text-sm text-muted">{t("eta", { days: quote.delivery_days })}</p>}
        <Notice code={problem} />
        <button
          type="button"
          onClick={submit}
          disabled={working || cart.loading || !address || adding || !method || quote.issues.length > 0 || !quote.deliverable}
          className="eco-btn eco-btn-primary w-full"
        >
          {working && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
          {method === "cod" ? t("placeCod", { amount: money(quote.total) }) : t("payNow", { amount: money(quote.total) })}
        </button>
        <p className="flex items-start gap-2 text-sm text-muted"><ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> {t("secure")}</p>
        <p className="text-xs text-muted">{t("agree")} <SiteLink href="/terms" className="underline">{t("terms")}</SiteLink> · <SiteLink href={storePath("/returns")} className="underline">{t("returnsPolicy")}</SiteLink></p>
      </aside>
    </div>
  );
}
