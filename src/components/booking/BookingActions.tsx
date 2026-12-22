"use client";

import { CreditCard, LoaderCircle, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { cancelBooking, requestCancellation } from "@/actions/booking";
import { confirmOnlinePayment, reportFailedPayment, startOnlinePayment } from "@/actions/payment";
import { usePathname, useRouter } from "@/i18n/navigation";
import { buttonClass } from "../ui/Button";
import { Field, FormMessage } from "../ui/Form";
import { useMoney } from "./use-money";

export function PrintButton({ label }: { label?: string }) {
  const t = useTranslations("booking.detail");
  return (
    <button type="button" onClick={() => window.print()} className={buttonClass("glass", "!min-h-11 !px-5 !py-2 print:hidden")}>
      <Printer aria-hidden="true" className="size-4" /> {label ?? t("print")}
    </button>
  );
}

interface RazorpayResponse { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
interface RazorpayFailure { error?: { metadata?: { order_id?: string; payment_id?: string } } }
interface RazorpayInstance { open(): void; on(event: "payment.failed", handler: (response: RazorpayFailure) => void): void }
type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

let checkoutScript: Promise<RazorpayConstructor> | null = null;

/** Loads Razorpay's own Checkout script once, only when the customer chooses to pay. */
function loadCheckout(nonce: string | undefined): Promise<RazorpayConstructor> {
  const ready = () => (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
  if (ready()) return Promise.resolve(ready()!);
  checkoutScript ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    if (nonce) script.nonce = nonce;
    script.onload = () => (ready() ? resolve(ready()!) : reject(new Error("unavailable")));
    script.onerror = () => {
      checkoutScript = null;
      reject(new Error("unavailable"));
    };
    document.head.append(script);
  });
  return checkoutScript;
}

/**
 * Pays what the server says is due. Success is shown only after the server has checked
 * Razorpay's signature and the payment itself; the browser's word is never enough.
 */
export function PayButton({ bookingId, amount, nonce }: { bookingId: string; amount: number; nonce?: string }) {
  const t = useTranslations("booking.pay");
  const money = useMoney();
  const router = useRouter();
  const pathname = usePathname();
  const [problem, setProblem] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [working, start] = useTransition();

  function pay() {
    setProblem(undefined);
    setNotice(undefined);
    start(async () => {
      const started = await startOnlinePayment(bookingId).catch(() => ({ ok: false as const, code: "GENERIC" }));
      if (!started.ok) return setProblem(started.code);
      let Razorpay: RazorpayConstructor;
      try {
        Razorpay = await loadCheckout(nonce);
      } catch {
        return setProblem("PAYMENT_PROVIDER_ERROR");
      }
      const { checkout } = started;
      await new Promise<void>((done) => {
        const instance = new Razorpay({
          key: checkout.key,
          order_id: checkout.orderId,
          amount: checkout.amount,
          currency: checkout.currency,
          name: "Kalai Travels",
          description: checkout.description,
          prefill: checkout.prefill,
          theme: { color: "#6c4cf5" },
          modal: { ondismiss: () => done(), confirm_close: true },
          handler: async (response: RazorpayResponse) => {
            setNotice(t("checking"));
            const result = await confirmOnlinePayment({
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            }).catch(() => ({ ok: false as const, code: "PAYMENT_PENDING" }));
            // The page then shows a lasting confirmation, read from the database.
            if (result.ok) router.replace(`${pathname}?paid=1`, { scroll: false }); else {
              setNotice(undefined);
              setProblem(result.code);
            }
            done();
          },
        });
        instance.on("payment.failed", (response) => {
          const orderId = response.error?.metadata?.order_id;
          const paymentId = response.error?.metadata?.payment_id;
          // The server asks Razorpay itself before recording anything.
          if (orderId && paymentId) void reportFailedPayment({ orderId, paymentId }).then(() => router.refresh());
        });
        instance.open();
      });
    });
  }

  return (
    <div className="grid gap-3">
      <button type="button" disabled={working} onClick={pay} className={buttonClass("primary", "disabled:opacity-70")}>
        {working ? <LoaderCircle aria-hidden="true" className="size-5 animate-spin" /> : <CreditCard aria-hidden="true" className="size-5" />}
        {t("action", { amount: money(amount) })}
      </button>
      {notice && <p role="status" className="text-[#7be8a4]">{notice}</p>}
      <FormMessage code={problem} />
      <p className="text-sm text-muted">{t("secure")}</p>
    </div>
  );
}

/** Cancels, or asks the team to cancel, after confirmation. Any fee comes from the database. */
export function CancelBooking({ bookingId, cutoffHours, mode, fee }: { bookingId: string; cutoffHours: number; mode: "cancel" | "request"; fee: number | null }) {
  const t = useTranslations("booking.detail");
  const common = useTranslations("common");
  const money = useMoney();
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string>();
  const [working, start] = useTransition();
  const request = mode === "request";

  function cancel() {
    setProblem(undefined);
    start(async () => {
      const action = request ? requestCancellation : cancelBooking;
      const result = await action(bookingId, reason).catch(() => ({ ok: false as const, code: "GENERIC" }));
      if (result.ok) dialog.current?.close();
      else setProblem(result.code);
    });
  }

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={buttonClass("glass", "!min-h-11 !px-5 !py-2 print:hidden")}>
        {t(request ? "requestCancel" : "cancelAction")}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="cancel-title"
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-3xl border border-line bg-navy p-6 text-white backdrop:bg-ink/80 backdrop:backdrop-blur-sm sm:p-8"
      >
        <h2 id="cancel-title" className="card-title text-2xl">{t(request ? "requestCancelTitle" : "cancelTitle")}</h2>
        <p className="mt-3 text-muted">{request ? t("requestCancelText") : t("cancelText", { hours: cutoffHours })}</p>
        {fee != null && Number(fee) > 0 && <p className="mt-3 rounded-xl border border-[#ffb86b]/40 bg-[#ffb86b]/10 p-3 text-[#ffcf99]">{t("cancelFee", { fee: money(Number(fee)) })}</p>}
        <div className="mt-5">
          <Field label={t("cancelReason")}>
            {(props) => <textarea {...props} rows={3} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />}
          </Field>
        </div>
        <div className="mt-5 grid gap-4">
          <FormMessage code={problem} />
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={working} onClick={cancel} className={buttonClass("primary", "!bg-[#c22f42] !shadow-none hover:!bg-[#d63d51] disabled:opacity-70")}>
              {working && <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />}
              {t(working ? "cancelling" : request ? "requestCancel" : "cancelAction")}
            </button>
            <button type="button" disabled={working} onClick={() => dialog.current?.close()} className={buttonClass("glass")}>{common("back")}</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
