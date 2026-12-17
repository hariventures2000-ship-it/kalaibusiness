import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { assignBooking, cancelBooking, confirmBooking, moveTrip, recordCash, rejectBooking, setFinalFare } from "@/actions/bookings";
import { ActionButton, Form, Input, Select } from "@/components/Form";
import { Details, Empty, PageTitle, Panel, Pill } from "@/components/ui";
import { requireAccess } from "@/lib/access";
import { getVehicleOptions, isUuid, need } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

interface FareLine { code: string; label?: string; quantity?: number; rate?: number; amount: number }

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("bookings") };
}

export default async function BookingPage({ params }: PageProps<"/bookings/[id]">) {
  await requireAccess("kalai-travels");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: booking, error } = await supabase.from("bookings").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!booking) notFound();

  const [assignment, history, payments, vehicles, drivers] = await Promise.all([
    supabase.from("booking_assignments").select("vehicle_id, driver_id, vehicles(name, registration_number), drivers(full_name, phone)").eq("booking_id", id).eq("is_active", true).maybeSingle(),
    supabase.from("booking_status_history").select("id, status, note, created_at").eq("booking_id", id).order("created_at").order("id").then(need),
    supabase.from("payments").select("id, amount, method, note, created_at").eq("booking_id", id).order("created_at").then(need),
    getVehicleOptions(),
    supabase.from("drivers").select("id, full_name, is_active").order("full_name").then(need),
  ]);
  if (assignment.error) throw new Error(assignment.error.message);
  const assigned = assignment.data as unknown as {
    vehicle_id: string; driver_id: string | null;
    vehicles: { name: string; registration_number: string | null }; drivers: { full_name: string; phone: string } | null;
  } | null;

  const t = await getTranslations("booking");
  const show = await getShow();
  const status: string = booking.status;
  const isOpen = ["pending", "confirmed", "vehicle_assigned", "driver_assigned"].includes(status);
  const isOver = ["cancelled", "rejected"].includes(status);
  const fields = { booking: id };
  const hidden = <input type="hidden" name="booking" value={id} />;
  const lines = booking.estimate.lines as FareLine[];
  const received = payments.reduce((sum, item) => sum + Number(item.amount), 0);

  return (
    <>
      <PageTitle title={booking.reference} text={t("requestedOn", { date: show.time(booking.created_at) })} action={<Pill status={status}>{t(`status.${status}`)}</Pill>} />
      <div className="grid gap-6 xl:grid-cols-[1.1fr_1fr]">
        <div className="grid content-start gap-6">
          <Panel title={t("details")}>
            <Details rows={[
              [t("customer"), <Link key="c" href={`/customers/${booking.customer_id}`} className="link">{booking.contact_name}</Link>],
              [t("phone"), <a key="p" href={`tel:${booking.contact_phone.replace(/[^\d+]/g, "")}`} className="link">{booking.contact_phone}</a>],
              [t("email"), booking.contact_email],
              [t("requestedVehicle"), booking.vehicle_name],
              [t("tripType"), t(`tripTypes.${booking.trip_type}`)],
              [t("pickup"), booking.pickup_location],
              [t("drop"), booking.drop_location],
              [t("starts"), show.time(booking.starts_at)],
              [t(booking.trip_type === "one_way" ? "expectedEnd" : "ends"), show.time(booking.ends_at)],
              [t("distance"), booking.distance_km && `${show.count(booking.distance_km)} km`],
              [t("passengers"), booking.passenger_count],
              [t("requirements"), booking.requirements],
              [t("note"), booking.status_note],
            ]} />
          </Panel>
          <Panel title={t("history")}>
            <ol className="grid gap-3 border-l-2 border-line pl-5">
              {history.map((item) => (
                <li key={item.id}>
                  <p className="font-medium">{t(`status.${item.status}`)}</p>
                  <p className="text-sm text-muted">{show.time(item.created_at)}{item.note && ` · ${item.note}`}</p>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="grid content-start gap-6">
          {status === "pending" && (
            <Panel title={t("decide")}>
              <p className="mb-4 text-muted">{t("decideText")}</p>
              <div className="grid gap-5">
                <ActionButton action={confirmBooking} fields={fields} label={t("confirm")} tone="main" />
                <Form action={rejectBooking} submit={t("reject")} tone="quiet" className="grid gap-3 border-t border-line pt-5">
                  {hidden}
                  <Input label={t("reason")} name="reason" maxLength={300} hint={t("reasonHint")} />
                </Form>
              </div>
            </Panel>
          )}

          {!isOver && (
            <Panel title={t("assignment")}>
              {assigned ? (
                <Details rows={[
                  [t("vehicle"), [assigned.vehicles.name, assigned.vehicles.registration_number].filter(Boolean).join(" · ")],
                  [t("driver"), assigned.drivers ? `${assigned.drivers.full_name} · ${assigned.drivers.phone}` : t("noDriver")],
                ]} />
              ) : <p className="text-muted">{t("notAssigned")}</p>}
              {isOpen && (
                <div className="mt-5">
                  <Form action={assignBooking} submit={t("assign")}>
                    {hidden}
                    <Select label={t("vehicle")} name="vehicle" defaultValue={assigned?.vehicle_id ?? booking.vehicle_id}
                      options={vehicles.map((item) => ({ value: item.id, label: `${item.name} (${item.seats})`, disabled: item.status !== "active" || item.seats < booking.passenger_count }))} />
                    <Select label={t("driver")} name="driver" defaultValue={assigned?.driver_id ?? ""} empty={t("noDriver")}
                      options={drivers.filter((item) => item.is_active).map((item) => ({ value: item.id, label: item.full_name }))} />
                  </Form>
                </div>
              )}
              {status === "driver_assigned" && <div className="mt-5"><ActionButton action={moveTrip} fields={{ ...fields, status: "trip_started" }} label={t("start")} /></div>}
              {status === "trip_started" && <div className="mt-5"><ActionButton action={moveTrip} fields={{ ...fields, status: "trip_completed" }} label={t("complete")} tone="main" confirm={t("completeConfirm")} /></div>}
            </Panel>
          )}

          <Panel title={t("fare")}>
            {lines.length === 0 ? <p className="text-muted">{t("quoteText")}</p> : (
              <dl>
                {lines.map((line, index) => (
                  <div key={index} className="flex justify-between gap-4 py-1">
                    <dt className="text-muted">
                      {line.code === "other" ? line.label : t(`lines.${line.code}`)}
                      {line.quantity != null && line.rate != null && ` (${show.count(Number(line.quantity))} × ${show.money(line.rate)})`}
                    </dt>
                    <dd>{show.money(line.amount)}</dd>
                  </div>
                ))}
                <div className="mt-2 flex justify-between gap-4 border-t border-line pt-2 font-semibold">
                  <dt>{t("estimate")}</dt><dd>{show.money(booking.estimated_total)}</dd>
                </div>
              </dl>
            )}
            {booking.final_fare !== null && (
              <p className="mt-2 flex justify-between gap-4 text-lg font-semibold text-cyan"><span>{t("finalFare")}</span><span>{show.money(booking.final_fare)}</span></p>
            )}
            {!isOver && (
              <div className="mt-5 border-t border-line pt-5">
                <Form action={setFinalFare} submit={t("setFare")} tone="quiet" className="grid gap-3">
                  {hidden}
                  <Input label={t("finalFareField")} name="amount" inputMode="decimal" defaultValue={booking.final_fare ?? booking.estimated_total ?? ""} />
                </Form>
              </div>
            )}
          </Panel>

          <Panel title={t("payments")} action={<Pill status={booking.payment_status}>{t(`paymentStatus.${booking.payment_status}`)}</Pill>}>
            <p className="text-muted">{t("chosenMethod", { method: t(`paymentMethod.${booking.payment_method}`) })}</p>
            {payments.length === 0 ? <div className="mt-4"><Empty>{t("noPayments")}</Empty></div> : (
              <ul className="mt-3 divide-y divide-line">
                {payments.map((item) => (
                  <li key={item.id} className="flex justify-between gap-4 py-2.5">
                    <span>{t(`paymentMethod.${item.method}`)} · {show.time(item.created_at)}{item.note && <span className="block text-sm text-muted">{item.note}</span>}</span>
                    <span className="font-semibold">{show.money(item.amount)}</span>
                  </li>
                ))}
                <li className="flex justify-between gap-4 py-2.5 font-semibold"><span>{t("received")}</span><span>{show.money(received)}</span></li>
              </ul>
            )}
            {!["pending", "rejected"].includes(status) && (
              <div className="mt-5 border-t border-line pt-5">
                <Form action={recordCash} submit={t("recordCash")} tone="quiet">
                  {hidden}
                  <Input label={t("cashAmount")} name="amount" inputMode="decimal" />
                  <Input label={t("cashNote")} name="note" maxLength={200} />
                </Form>
              </div>
            )}
          </Panel>

          {!isOver && status !== "trip_completed" && status !== "pending" && (
            <Panel title={t("cancelTitle")}>
              <Form action={cancelBooking} submit={t("cancel")} tone="danger" className="grid gap-3">
                {hidden}
                <Input label={t("reason")} name="reason" maxLength={300} hint={t("reasonHint")} />
              </Form>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
