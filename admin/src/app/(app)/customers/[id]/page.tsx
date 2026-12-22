import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { saveCustomer, setCustomerStatus } from "@/actions/customers";
import { ActionButton, Form, Input } from "@/components/Form";
import { Details, Empty, PageTitle, Panel, Pill } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { isUuid, need } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("customers") };
}

export default async function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  await requireOwner();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: person, error } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!person) notFound();
  const [role, bookings, enquiries, payments, photo] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", id).maybeSingle(),
    supabase.from("bookings").select("id, reference, pickup_location, drop_location, starts_at, status").eq("customer_id", id).order("created_at", { ascending: false }).limit(50).then(need),
    supabase.from("customer_enquiries").select("id, subject, status, created_at").eq("customer_id", id).order("created_at", { ascending: false }).limit(50).then(need),
    supabase.from("payments").select("id, amount, method, created_at, bookings!inner(id, reference, customer_id)").eq("bookings.customer_id", id).order("created_at", { ascending: false }).limit(50).then(need),
    // Private photo: the link works for ten minutes.
    person.avatar_path ? supabase.storage.from("avatars").createSignedUrl(person.avatar_path, 600) : null,
  ]);
  if (role.data?.role !== "CUSTOMER") notFound();
  const paid = payments as unknown as { id: string; amount: number; method: string; created_at: string; bookings: { id: string; reference: string } }[];
  const picture = photo?.data?.signedUrl;
  const t = await getTranslations("customer");
  const booking = await getTranslations("booking");
  const enquiry = await getTranslations("enquiry");
  const common = await getTranslations("common");
  const show = await getShow();
  const isDisabled = person.status === "disabled";

  return (
    <>
      <PageTitle title={person.full_name || t("noName")} action={<Pill status={person.status}>{t(`status.${person.status}`)}</Pill>} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title={t("details")}>
          <div className="mb-4 flex items-center gap-4">
            {picture ? (
              // A signed, short-lived address must not be stored by the image optimizer.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={picture} alt="" width={72} height={72} className="size-18 rounded-2xl object-cover" />
            ) : <span aria-hidden="true" className="title grid size-18 shrink-0 place-items-center rounded-2xl bg-violet-deep text-2xl">{(person.full_name || "K").slice(0, 1)}</span>}
            <p className="text-muted">{t("totals", { bookings: bookings.length, enquiries: enquiries.length, paid: show.money(paid.reduce((sum, item) => sum + Number(item.amount), 0)) })}</p>
          </div>
          <Details rows={[
            [t("email"), person.email],
            [t("phone"), person.phone],
            [t("language"), person.preferred_language === "ta" ? "தமிழ்" : "English"],
            [t("joined"), show.date(person.created_at)],
          ]} />
          <div className="mt-5 grid gap-5 border-t border-line pt-5">
            <Form action={saveCustomer} submit={common("save")}>
              <input type="hidden" name="user" value={id} />
              <Input label={t("name")} name="name" maxLength={80} autoComplete="off" defaultValue={person.full_name} />
              <Input label={t("phone")} name="phone" type="tel" maxLength={24} autoComplete="off" defaultValue={person.phone ?? ""} />
            </Form>
            <ActionButton
              action={setCustomerStatus}
              fields={{ user: id, status: isDisabled ? "active" : "disabled" }}
              label={t(isDisabled ? "enable" : "disable")}
              confirm={isDisabled ? undefined : t("disableConfirm")}
            />
          </div>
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
        <Panel title={t("payments")} className="xl:col-span-2">
          {paid.length === 0 ? <Empty>{t("noPayments")}</Empty> : (
            <ul className="divide-y divide-line">
              {paid.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span><Link href={`/bookings/${item.bookings.id}`} className="link">{item.bookings.reference}</Link><span className="block text-sm text-muted">{booking(`paymentMethod.${item.method}`)} · {show.time(item.created_at)}</span></span>
                  <span className="font-semibold">{show.money(item.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
