import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { answerEnquiry } from "@/actions/content";
import { Area, Form, Select } from "@/components/Form";
import { Details, PageTitle, Panel, Pill } from "@/components/ui";
import { businessNames, requireAccess, type BusinessSlug } from "@/lib/access";
import { isUuid } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("enquiries") };
}

export default async function EnquiryPage({ params }: PageProps<"/enquiries/[id]">) {
  await requireAccess("staff");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: item, error } = await supabase.from("customer_enquiries").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!item) notFound();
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
      </div>
    </>
  );
}
