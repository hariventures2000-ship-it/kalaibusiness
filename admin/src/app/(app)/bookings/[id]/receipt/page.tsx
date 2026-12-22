import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/PrintButton";
import { Details, PageTitle, Panel } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { isUuid, need } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

interface FareLine { code: string; label?: string; quantity?: number; rate?: number; amount: number }

export async function generateMetadata() {
  return { title: (await getTranslations("booking"))("receipt") };
}

/** A printable summary of one booking, built only from what the database recorded. */
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: booking, error } = await supabase.from("bookings").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!booking) notFound();
  const [assignment, payments, refunds, settings] = await Promise.all([
    supabase.from("booking_assignments").select("vehicles(name, registration_number), drivers(full_name)").eq("booking_id", id).eq("is_active", true).maybeSingle(),
    supabase.from("payments").select("id, amount, method, provider_reference, created_at").eq("booking_id", id).order("created_at").then(need),
    supabase.from("refunds").select("id, amount, status, created_at").eq("booking_id", id).eq("status", "processed").order("created_at").then(need),
    supabase.from("company_settings").select("phone, email, address_en").maybeSingle(),
  ]);
  const assigned = assignment.data as unknown as { vehicles: { name: string; registration_number: string | null }; drivers: { full_name: string } | null } | null;
  const t = await getTranslations("booking");
  const show = await getShow();
  const lines = (booking.estimate?.lines ?? []) as FareLine[];
  const paid = payments.reduce((sum, item) => sum + Number(item.amount), 0);
  const refunded = refunds.reduce((sum, item) => sum + Number(item.amount), 0);
  const price = booking.final_fare ?? booking.estimated_total;
  const company = settings.data;

  return (
    <>
      <PageTitle
        title={`${t("receipt")} · ${booking.reference}`}
        text={[company?.phone, company?.email, company?.address_en].filter(Boolean).join(" · ") || "Kalai Travels"}
        action={<><PrintButton label={t("print")} /><Link href={`/bookings/${id}`} className="button button-quiet no-print">{t("backToBooking")}</Link></>}
      />
      <div className="grid gap-6">
        <Panel title={t("details")}>
          <Details rows={[
            [t("reference"), booking.reference],
            [t("statusLabel"), t(`status.${booking.status}`)],
            [t("customer"), booking.contact_name],
            [t("phone"), booking.contact_phone],
            [t("tripType"), t(`tripTypes.${booking.trip_type}`)],
            [t("pickup"), booking.pickup_location],
            [t("stops"), booking.stops?.length ? booking.stops.join(" → ") : null],
            [t("drop"), booking.drop_location],
            [t("starts"), show.time(booking.starts_at)],
            [t("distance"), booking.distance_km && `${show.count(booking.distance_km)} km`],
            [t("passengers"), booking.passenger_count],
            [t("vehicle"), assigned ? [assigned.vehicles.name, assigned.vehicles.registration_number].filter(Boolean).join(" · ") : booking.vehicle_name],
            [t("driver"), assigned?.drivers?.full_name ?? null],
          ]} />
        </Panel>
        <Panel title={t("fare")}>
          <dl>
            {lines.map((line, index) => (
              <div key={index} className="flex justify-between gap-4 py-1">
                <dt className="text-muted">{line.code === "other" ? line.label : t(`lines.${line.code}`)}</dt>
                <dd>{show.money(line.amount)}</dd>
              </div>
            ))}
            {booking.final_fare !== null && <div className="flex justify-between gap-4 py-1"><dt>{t("finalFare")}</dt><dd>{show.money(booking.final_fare)}</dd></div>}
            <div className="mt-2 flex justify-between gap-4 border-t border-line pt-2 font-semibold"><dt>{t("totalFare")}</dt><dd>{price == null ? t("quoteNeeded") : show.money(price)}</dd></div>
            <div className="flex justify-between gap-4 py-1"><dt>{t("paidAmount")}</dt><dd>{show.money(paid)}</dd></div>
            {refunded > 0 && <div className="flex justify-between gap-4 py-1"><dt>{t("refundedAmount")}</dt><dd>−{show.money(refunded)}</dd></div>}
            {price != null && <div className="flex justify-between gap-4 py-1 font-semibold"><dt>{t("balance")}</dt><dd>{show.money(Math.max(Number(price) - paid, 0))}</dd></div>}
          </dl>
          {payments.length > 0 && (
            <ul className="mt-4 divide-y divide-line text-[0.95rem]">
              {payments.map((item) => (
                <li key={item.id} className="flex justify-between gap-4 py-2">
                  <span>{t(`paymentMethod.${item.method}`)} · {show.time(item.created_at)}{item.provider_reference && ` · ${item.provider_reference}`}</span>
                  <span>{show.money(item.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
