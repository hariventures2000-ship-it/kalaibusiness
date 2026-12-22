"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { answerQuotation } from "@/actions/enquiry";

const button = "min-h-11 rounded-full px-5 py-2 font-semibold disabled:opacity-60";

/** Accept or decline, with a second press to confirm because the answer is final. */
export function QuotationReply({ id }: { id: string }) {
  const t = useTranslations("dashboard.quote");
  const errors = useTranslations("errors");
  const [choice, setChoice] = useState<"accept" | "decline" | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const send = () => start(async () => {
    const result = await answerQuotation(id, choice === "accept");
    if (!result.ok) {
      setCode(result.code);
      setChoice(null);
    }
  });
  return (
    <div className="mt-4">
      {choice ? (
        <div className="flex flex-wrap items-center gap-3">
          <p>{t(choice === "accept" ? "confirmAccept" : "confirmDecline")}</p>
          <button type="button" disabled={pending} onClick={send} className={`${button} bg-violet-deep`}>{t("yes")}</button>
          <button type="button" disabled={pending} onClick={() => setChoice(null)} className={`${button} border border-line bg-white/7`}>{t("no")}</button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => { setCode(null); setChoice("accept"); }} className={`${button} bg-violet-deep`}>{t("accept")}</button>
          <button type="button" onClick={() => { setCode(null); setChoice("decline"); }} className={`${button} border border-line bg-white/7`}>{t("decline")}</button>
        </div>
      )}
      {code && <p role="alert" className="mt-3 text-[var(--danger)]">{errors(errors.has(code) ? code : "GENERIC")}</p>}
    </div>
  );
}
