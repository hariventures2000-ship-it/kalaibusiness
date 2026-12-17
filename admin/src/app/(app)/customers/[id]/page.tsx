import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { setCustomerStatus } from "@/actions/super";
import { ActionButton } from "@/components/Form";
import { Details, Empty, PageTitle, Panel, Pill } from "@/components/ui";
import { requireAccess } from "@/lib/access";
import { isUuid, need } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("customers") };
}

export default async function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  const account = await requireAccess("staff");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: person, error } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!person) notFound();
  // Each staff member only receives the bookings and enquiries of businesses they manage.
  const [role, bookings, enquiries] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", id).maybeSingle(),
    supabase.from("bookings").select("id, reference, pickup_location, drop_location, starts_at, status").eq("customer_id", id).order("created_at", { ascending: false }).limit(50).then(need),
    supabase.from("customer_enquiries").select("id, subject, status, created_at").eq("customer_id", id).order("created_at", { ascending: false }).limit(50).then(need),
  ]);
  const t = await getTranslations("customer");
  const booking = await getTranslations("booking");
  const enquiry = await getTranslations("enquiry");
  const show = await getShow();
  const isDisabled = person.status === "disabled";

  return (
    <>
      <PageTitle title={person.full_name || t("noName")} action={<Pill status={person.status}>{t(`status.${person.status}`)}</Pill>} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title={t("details")}>
          <Details rows={[
            [t("email"), person.email],
            [t("phone"), person.phone],
            [t("language"), person.preferred_language === "ta" ? "தமிழ்" : "English"],
            [t("joined"), show.date(person.created_at)],
          ]} />
          {account.can("super") && role.data?.role === "CUSTOMER" && (
            <div className="mt-5 border-t border-line pt-5">
              <ActionButton
                action={setCustomerStatus}
                fields={{ user: id, status: isDisabled ? "active" : "disabled" }}
                label={t(isDisabled ? "enable" : "disable")}
                confirm={isDisabled ? undefined : t("disableConfirm")}
              />
            </div>
          )}
        </Panel>
        <Panel title={t("enquiries")}>
          {enquiries.length === 0 ? <Empty>{enquiry("empty")}</Empty> : (
            <ul className="divide-y divide-line">
              {enquiries.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <Link href={`/enquiries/${item.id}`} className="link">{item.subject}</Link>
                  <Pill status={item.status}>{enquiry(`status.${item.status}`)}</Pill>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        {account.can("kalai-travels") && (
          <Panel title={t("bookings")} className="xl:col-span-2">
            {bookings.length === 0 ? <Empty>{booking("empty")}</Empty> : (
              <ul className="divide-y divide-line">
                {bookings.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span><Link href={`/bookings/${item.id}`} className="link">{item.reference}</Link><span className="block text-sm text-muted">{item.pickup_location} → {item.drop_location} · {show.time(item.starts_at)}</span></span>
                    <Pill status={item.status}>{booking(`status.${item.status}`)}</Pill>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
      </div>
    </>
  );
}
