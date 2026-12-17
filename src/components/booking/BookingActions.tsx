"use client";

import { LoaderCircle, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { cancelBooking } from "@/actions/booking";
import { buttonClass } from "../ui/Button";
import { Field, FormMessage } from "../ui/Form";

export function PrintButton() {
  const t = useTranslations("booking.detail");
  return (
    <button type="button" onClick={() => window.print()} className={buttonClass("glass", "!min-h-11 !px-5 !py-2 print:hidden")}>
      <Printer aria-hidden="true" className="size-4" /> {t("print")}
    </button>
  );
}

/** Asks for confirmation in a dialog before cancelling. */
export function CancelBooking({ bookingId, cutoffHours }: { bookingId: string; cutoffHours: number }) {
  const t = useTranslations("booking.detail");
  const common = useTranslations("common");
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string>();
  const [working, start] = useTransition();

  function cancel() {
    setProblem(undefined);
    start(async () => {
      const result = await cancelBooking(bookingId, reason).catch(() => ({ ok: false as const, code: "GENERIC" }));
      if (result.ok) dialog.current?.close();
      else setProblem(result.code);
    });
  }

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={buttonClass("glass", "!min-h-11 !px-5 !py-2 print:hidden")}>
        {t("cancelAction")}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="cancel-title"
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-3xl border border-line bg-navy p-6 text-white backdrop:bg-ink/80 backdrop:backdrop-blur-sm sm:p-8"
      >
        <h2 id="cancel-title" className="card-title text-2xl">{t("cancelTitle")}</h2>
        <p className="mt-3 mb-5 text-muted">{t("cancelText", { hours: cutoffHours })}</p>
        <Field label={t("cancelReason")}>
          {(props) => <textarea {...props} rows={3} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />}
        </Field>
        <div className="mt-5 grid gap-4">
          <FormMessage code={problem} />
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={working} onClick={cancel} className={buttonClass("primary", "!bg-[#c22f42] !shadow-none hover:!bg-[#d63d51] disabled:opacity-70")}>
              {working && <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />}
              {t(working ? "cancelling" : "cancelAction")}
            </button>
            <button type="button" disabled={working} onClick={() => dialog.current?.close()} className={buttonClass("glass")}>{common("back")}</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
