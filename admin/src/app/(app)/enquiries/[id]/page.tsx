import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { answerEnquiry, sendQuotation } from "@/actions/content";
import { saveEnquiryNote } from "@/actions/eco";
import { Area, Form, Input, Select } from "@/components/Form";
import { Details, PageTitle, Panel, Pill } from "@/components/ui";
import { businessNames, requireOwner, type BusinessSlug } from "@/lib/access";
import { isUuid } from "@/lib/data";
import { getShow, indiaDate, indiaDay } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("enquiries") };
}

export default async function EnquiryPage({ params }: PageProps<"/enquiries/[id]">) {
  await requireOwner();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: item, error } = await supabase.from("customer_enquiries").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!item) notFound();
  // The owner's private note: a separate table, because customers can read their enquiry row.
  const { data: note } = await supabase.from("enquiry_notes").select("note").eq("enquiry_id", id).maybeSingle();
  const t = await getTranslations("enquiry");
  const show = await getShow();
  return (
    <>
      <PageTitle title={item.subject} text={show.time(item.created_at)} action={<Pill status={item.status}>{t(`status.${item.status}`)}</Pill>} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel>
          <Details rows={[
            [t("from"), item.customer_id ? <Link href={`/customers/${item.customer_id}`} className="link">{item.name}</Link> : item.name],
            [t("email"), <a key="e" href={`mailto:${item.email}?subject=${encodeURIComponent(`Re: ${item.subject}`)}`} className="link break-all">{item.email}</a>],
            [t("phone"), <a key="p" href={`tel:${item.phone.replace(/[^\d+]/g, "")}`} className="link">{item.phone}</a>],
            [t("business"), item.business_slug ? businessNames[item.business_slug as BusinessSlug] : t("general")],
            [t("type"), t(item.kind === "quotation" ? "quotation" : "enquiry")],
          ]} />
          <p className="mt-4 rounded-xl bg-black/25 p-4 break-words whitespace-pre-line">{item.message}</p>
        </Panel>
        <Panel title={t("reply")}>
          <p className="mb-5 text-muted">{t(item.customer_id ? "replyAccount" : "replyGuest")}</p>
          <Form action={answerEnquiry} submit={t("save")} className="grid gap-4">
            <input type="hidden" name="id" value={id} />
            <Area label={t("response")} name="response" rows={7} maxLength={4000} defaultValue={item.response ?? ""} />
            <Select label={t("statusLabel")} name="status" defaultValue={item.status} options={["new", "in_progress", "responded", "closed"].map((value) => ({ value, label: t(`status.${value}`) }))} />
          </Form>
        </Panel>
        <Panel title={t("quotationTitle")} className="xl:col-span-2" action={item.quote_status && <Pill status={item.quote_status}>{t(`quoteStatus.${item.quote_status}`)}</Pill>}>
          {item.quote_status && (
            <Details rows={[
              [t("quoteAmount"), show.money(item.quote_amount)],
              [t("quoteValid"), show.date(item.quote_valid_until)],
              [t("quoteSent"), show.time(item.quoted_at)],
              [t("quoteDetails"), <span key="d" className="whitespace-pre-line">{item.quote_details}</span>],
            ]} />
          )}
          {item.quote_status !== "accepted" && (
            <div className={item.quote_status ? "mt-5 border-t border-line pt-5" : ""}>
              <p className="mb-5 text-muted">{t(item.customer_id ? "quoteText" : "quoteGuest")}</p>
              <Form action={sendQuotation} submit={t(item.quote_status ? "quoteReplace" : "quoteSend")} success={t("quoteSaved")}>
                <input type="hidden" name="id" value={id} />
                <Input label={t("quoteAmount")} name="amount" inputMode="decimal" defaultValue={item.quote_amount ?? ""} />
                <Input label={t("quoteValid")} name="valid_until" type="date" min={indiaDate(indiaDay())} defaultValue={item.quote_valid_until ?? indiaDate(indiaDay(15))} />
                <Area label={t("quoteDetails")} name="details" rows={5} maxLength={2000} hint={t("quoteDetailsHint")} defaultValue={item.quote_details ?? ""} />
              </Form>
            </div>
          )}
        </Panel>
        <Panel title={t("noteTitle")} className="xl:col-span-2">
          <p className="mb-4 text-muted">{t("noteText")}</p>
          <Form action={saveEnquiryNote} submit={t("noteSave")} className="grid gap-4">
            <input type="hidden" name="id" value={id} />
            <Area label={t("note")} name="note" rows={4} maxLength={2000} defaultValue={note?.note ?? ""} />
          </Form>
        </Panel>
      </div>
    </>
  );
}
