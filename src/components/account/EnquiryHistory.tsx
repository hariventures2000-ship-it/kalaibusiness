import { useFormatter, useTranslations } from "next-intl";
import { getBusiness } from "@/data/businesses";
import type { CustomerEnquiry } from "@/lib/customer";
import { useMoney } from "../booking/use-money";
import { QuotationReply } from "./QuotationReply";
import { Empty, StatusPill } from "./Panel";

/** True after the last valid day has ended in India. */
const isPast = (day: string) => new Date(`${day}T23:59:59+05:30`).getTime() < Date.now();

export function EnquiryHistory({ enquiries, showBusiness = false }: { enquiries: CustomerEnquiry[]; showBusiness?: boolean }) {
  const t = useTranslations("dashboard");
  const common = useTranslations("common");
  const format = useFormatter();
  const money = useMoney();
  if (enquiries.length === 0) return <Empty>{t("module.historyEmpty")}</Empty>;
  return (
    <ul className="divide-y divide-line">
      {enquiries.map((enquiry) => (
        <li key={enquiry.id} className="py-5 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <h3 className="card-title min-w-0 text-lg break-words">{enquiry.subject}</h3>
            <StatusPill status={enquiry.status}>{t(`enquiryStatus.${enquiry.status}`)}</StatusPill>
          </div>
          <p className="mt-1 text-[0.95rem] text-muted">
            {[
              showBusiness && (enquiry.business_slug ? getBusiness(enquiry.business_slug).name : common("general")),
              t(enquiry.kind === "quotation" ? "module.kindQuotation" : "module.kindEnquiry"),
              format.dateTime(new Date(enquiry.created_at), { dateStyle: "medium" }),
            ].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-3 break-words whitespace-pre-line text-[#d5d8ea]">{enquiry.message}</p>
          {enquiry.response && (
            <div className="mt-4 rounded-2xl border-l-4 border-cyan bg-white/6 p-4">
              <p className="font-semibold">{t("module.reply")}</p>
              <p className="mt-1 break-words whitespace-pre-line">{enquiry.response}</p>
            </div>
          )}
          {enquiry.quote_status && enquiry.quote_amount != null && enquiry.quote_valid_until && (
            <div className="mt-4 rounded-2xl border border-violet/50 bg-violet/10 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{t("quote.title")}</p>
                <StatusPill status={enquiry.quote_status === "accepted" ? "confirmed" : enquiry.quote_status === "declined" ? "cancelled" : "pending"}>{t(`quote.status.${enquiry.quote_status}`)}</StatusPill>
              </div>
              <p className="card-title mt-2 text-2xl">{money(enquiry.quote_amount)}</p>
              <p className="mt-2 break-words whitespace-pre-line">{enquiry.quote_details}</p>
              <p className="mt-2 text-[0.95rem] text-muted">{t(isPast(enquiry.quote_valid_until) ? "quote.expired" : "quote.valid", { date: format.dateTime(new Date(enquiry.quote_valid_until), { dateStyle: "medium" }) })}</p>
              {enquiry.quote_status === "sent" && !isPast(enquiry.quote_valid_until) && <QuotationReply id={enquiry.id} />}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
