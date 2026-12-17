import { useFormatter, useTranslations } from "next-intl";
import { getBusiness } from "@/data/businesses";
import type { CustomerEnquiry } from "@/lib/customer";
import { Empty, StatusPill } from "./Panel";

export function EnquiryHistory({ enquiries, showBusiness = false }: { enquiries: CustomerEnquiry[]; showBusiness?: boolean }) {
  const t = useTranslations("dashboard");
  const common = useTranslations("common");
  const format = useFormatter();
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
        </li>
      ))}
    </ul>
  );
}
