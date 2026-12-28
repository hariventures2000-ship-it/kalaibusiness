"use client";

import { CreditCard, LoaderCircle, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { cancelEcoOrder } from "@/actions/eco";
import { useRouter } from "@/i18n/navigation";
import { usePayOrder } from "./Checkout";
import { Notice } from "./Forms";

export function PayAgain({ orderId, number, nonce }: { orderId: string; number: string; nonce?: string }) {
  const t = useTranslations("eco.order");
  const pay = usePayOrder(nonce);
  const [problem, setProblem] = useState<string>();
  const [working, start] = useTransition();
  return (
    <div className="grid gap-2">
      <button type="button" disabled={working} onClick={() => start(() => pay(orderId, number, setProblem))} className="eco-btn eco-btn-primary w-fit">
        {working ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <CreditCard aria-hidden="true" className="size-4" />} {t("payNow")}
      </button>
      <Notice code={problem} />
    </div>
  );
}

/** Cancels at once when nothing is paid yet; otherwise asks the store, which refunds. */
export function CancelOrder({ orderId, paid }: { orderId: string; paid: boolean }) {
  const t = useTranslations("eco.order");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string>();
  const [working, start] = useTransition();
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="eco-btn eco-btn-danger eco-btn-sm w-fit">
        <XCircle aria-hidden="true" className="size-4" /> {paid ? t("requestCancel") : t("cancel")}
      </button>
    );
  }
  return (
    <div className="grid gap-3 rounded-2xl border border-[var(--line)] p-4">
      <label htmlFor="cancel-reason" className="font-medium">{t("cancelReason")}</label>
      <textarea id="cancel-reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} rows={2} className="eco-field" />
      {paid && <p className="text-sm text-muted">{t("refundNote")}</p>}
      <Notice code={problem} />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={working}
          onClick={() => start(async () => {
            const result = await cancelEcoOrder(orderId, reason);
            if (!result.ok) return setProblem(result.code);
            setOpen(false);
            router.refresh();
          })}
          className="eco-btn eco-btn-danger eco-btn-sm"
        >
          {working && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />} {paid ? t("sendRequest") : t("confirmCancel")}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="eco-btn eco-btn-ghost eco-btn-sm">{t("keep")}</button>
      </div>
    </div>
  );
}

export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="eco-btn eco-btn-primary eco-btn-sm eco-no-print">{label}</button>
  );
}
