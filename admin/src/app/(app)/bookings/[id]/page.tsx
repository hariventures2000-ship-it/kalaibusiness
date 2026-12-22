import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, MapPinned, MessageCircle, Phone, Printer } from "lucide-react";
import {
  addNote, assignBooking, cancelBooking, confirmBooking, declineCancellation, moveTrip, overrideBooking, recordCash, refundPayment,
  rejectBooking, requestInfo, setFinalFare,
} from "@/actions/bookings";
import { ActionButton, Area, Form, Input, Select } from "@/components/Form";
import { Details, Empty, PageTitle, Panel, Pill } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { getVehicleOptions, isUuid, need } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

interface FareLine { code: string; label?: string; quantity?: number; rate?: number; amount: number }

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("bookings") };
}

export default async function BookingPage({ params }: PageProps<"/bookings/[id]">) {
  await requireOwner();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: booking, error } = await supabase.from("bookings").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!booking) notFound();

  // Other trips holding a vehicle or driver at the same time, so busy ones can be marked.
  const period = `[${new Date(booking.starts_at).toISOString()},${new Date(booking.ends_at).toISOString()})`;
  const [assignment, history, payments, vehicles, drivers, refunds, orders, overlapping, notes, declines, summary] = await Promise.all([
    supabase.from("booking_assignments").select("vehicle_id, driver_id, vehicles(name, registration_number), drivers(full_name, phone)").eq("booking_id", id).eq("is_active", true).maybeSingle(),
    supabase.from("booking_status_history").select("id, status, note, created_at").eq("booking_id", id).order("created_at").order("id").then(need),
    supabase.from("payments").select("id, amount, method, note, provider_reference, created_at").eq("booking_id", id).order("created_at").then(need),
    getVehicleOptions(),
    supabase.from("drivers").select("id, full_name, status, driver_profiles(licence_expiry)").order("full_name").then(need),
    supabase.from("refunds").select("id, payment_id, amount, status, reason, failure_reason, created_at").eq("booking_id", id).order("created_at").then(need),
    supabase.from("payment_orders").select("id, provider_order_id, amount, status, created_at").eq("booking_id", id).order("created_at", { ascending: false }).limit(10).then(need),
    supabase.from("booking_assignments").select("vehicle_id, driver_id").eq("is_active", true).neq("booking_id", id).filter("period", "ov", period).then(need),
    supabase.from("booking_notes").select("id, kind, body, created_at, profiles(full_name)").eq("booking_id", id).order("created_at", { ascending: false }).then(need),
    supabase.from("assignment_declines").select("id, reason, created_at, drivers(full_name)").eq("booking_id", id).order("created_at", { ascending: false }).then(need),
    supabase.rpc("payment_summary", { p_booking: id }),
  ]);
  const busyVehicles = new Set(overlapping.map((item) => item.vehicle_id));
  const busyDrivers = new Set(overlapping.map((item) => item.driver_id).filter(Boolean));
  const money = (summary.data ?? {}) as { price?: number | null; paid?: number; refunded?: number; due_online?: number | null };
  const price = money.price == null ? null : Number(money.price);
  const paid = Number(money.paid ?? 0);
  const refundedTotal = Number(money.refunded ?? 0);
  const tripEnd = new Date(booking.ends_at).toISOString().slice(0, 10);
  type NoteRow = { id: number; kind: string; body: string; created_at: string; profiles: { full_name: string | null } | null };
  type DeclineRow = { id: number; reason: string | null; created_at: string; drivers: { full_name: string } | null };
  type DriverRow = { id: string; full_name: string; status: string; driver_profiles: { licence_expiry: string | null } | null };
  const phoneDigits = booking.contact_phone.replace(/[^\d+]/g, "");
  const whatsapp = phoneDigits.replace(/^\+/, "").replace(/^(\d{10})$/, "91$1");
  const place = (lat: number | null, lng: number | null, text: string) => (lat != null && lng != null ? `${lat},${lng}` : text);
  const directions = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(place(booking.pickup_lat, booking.pickup_lng, booking.pickup_location))}&destination=${encodeURIComponent(place(booking.drop_lat, booking.drop_lng, booking.drop_location))}${booking.stops?.length ? `&waypoints=${encodeURIComponent(booking.stops.join("|"))}` : ""}`;
  if (assignment.error) throw new Error(assignment.error.message);
  const assigned = assignment.data as unknown as {
    vehicle_id: string; driver_id: string | null;
    vehicles: { name: string; registration_number: string | null }; drivers: { full_name: string; phone: string } | null;
  } | null;

  const t = await getTranslations("booking");
  const show = await getShow();
  const status: string = booking.status;
  const isOpen = ["pending", "confirmed", "vehicle_assigned", "driver_assigned", "driver_accepted"].includes(status);
  const isOver = ["cancelled", "rejected"].includes(status);
  const fields = { booking: id };
  const hidden = <input type="hidden" name="booking" value={id} />;
  const lines = booking.estimate.lines as FareLine[];
  const received = payments.reduce((sum, item) => sum + Number(item.amount), 0);
  const refundedFor = (paymentId: string) => refunds
    .filter((item) => item.payment_id === paymentId && item.status !== "failed")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  return (
    <>
      <PageTitle
        title={booking.reference}
        text={t("requestedOn", { date: show.time(booking.created_at) })}
        action={<>
          <Pill status={status}>{t(`status.${status}`)}</Pill>
          <Link href={`/bookings/${id}/receipt`} className="button button-quiet"><Printer aria-hidden="true" className="size-4" /> {t("receipt")}</Link>
        </>}
      />
      <ul aria-label={t("contactCustomer")} className="mb-6 flex flex-wrap gap-3">
        <li><a href={`tel:${phoneDigits}`} className="button button-quiet"><Phone aria-hidden="true" className="size-4" /> {t("call")}</a></li>
        <li><a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className="button button-quiet"><MessageCircle aria-hidden="true" className="size-4" /> WhatsApp</a></li>
        <li><a href={`mailto:${booking.contact_email}?subject=${encodeURIComponent(booking.reference)}`} className="button button-quiet"><Mail aria-hidden="true" className="size-4" /> {t("emailCustomer")}</a></li>
        <li><a href={directions} target="_blank" rel="noopener noreferrer" className="button button-quiet"><MapPinned aria-hidden="true" className="size-4" /> {t("openRoute")}</a></li>
      </ul>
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
              [t("stops"), booking.stops?.length ? booking.stops.join(" → ") : null],
              [t("drop"), booking.drop_location],
              [t("starts"), show.time(booking.starts_at)],
              [t(["one_way", "airport"].includes(booking.trip_type) ? "expectedEnd" : "ends"), booking.ends_at && show.time(booking.ends_at)],
              [t("distance"), booking.distance_km && `${show.count(booking.distance_km)} km · ${t(booking.route_source === "maps" ? "measured" : "customerDistance")}`],
              [t("duration"), booking.duration_minutes && t("minutes", { count: booking.duration_minutes })],
              [t("passengers"), booking.passenger_count],
              [t("luggage"), booking.luggage_bags],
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

          <Panel title={t("notes")}>
            <p className="mb-4 text-sm text-muted">{t("notesText")}</p>
            {notes.length > 0 && (
              <ul className="mb-5 divide-y divide-line">
                {(notes as unknown as NoteRow[]).map((note) => (
                  <li key={note.id} className="py-3">
                    <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
                      <Pill status={note.kind === "driver_issue" ? "pending" : note.kind === "override" ? "rejected" : "draft"}>{t(`noteKinds.${note.kind}`)}</Pill>
                      {note.profiles?.full_name ?? ""} · {show.time(note.created_at)}
                    </p>
                    <p className="mt-1 break-words whitespace-pre-line">{note.body}</p>
                  </li>
                ))}
              </ul>
            )}
            <Form action={addNote} submit={t("addNote")} tone="quiet" className="grid gap-3" success={t("noteAdded")}>
              {hidden}
              <Area label={t("noteLabel")} name="body" rows={2} maxLength={1000} />
            </Form>
          </Panel>

          {(declines as unknown as DeclineRow[]).length > 0 && (
            <Panel title={t("declines")}>
              <ul className="divide-y divide-line">
                {(declines as unknown as DeclineRow[]).map((item) => (
                  <li key={item.id} className="py-3">
                    <p>{item.drivers?.full_name ?? "–"} <span className="text-sm text-muted">· {show.time(item.created_at)}</span></p>
                    {item.reason && <p className="text-muted">{item.reason}</p>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <div className="grid content-start gap-6">
          {status === "cancellation_requested" && (
            <Panel title={t("cancellationRequest")}>
              <p className="mb-4 text-muted">{t("cancellationRequestText")}</p>
              <div className="grid gap-5">
                <Form action={cancelBooking} submit={t("approveCancel")} tone="danger" className="grid gap-3">
                  {hidden}
                  <Input label={t("reason")} name="reason" maxLength={300} hint={t("reasonHint")} />
                </Form>
                <Form action={declineCancellation} submit={t("declineCancel")} tone="quiet" className="grid gap-3 border-t border-line pt-5">
                  {hidden}
                  <Input label={t("note")} name="reason" maxLength={300} hint={t("declineCancelHint")} />
                </Form>
              </div>
            </Panel>
          )}

          {["awaiting_payment", "payment_failed"].includes(status) && (
            <Panel title={t("waitingPayment")}><p className="text-muted">{t("waitingPaymentText")}</p></Panel>
          )}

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
                  [t("driverResponse"), assigned.drivers ? t(status === "driver_assigned" ? "responseWaiting" : ["driver_accepted", "driver_en_route", "driver_arrived", "trip_started", "trip_completed"].includes(status) ? "responseAccepted" : "responseNone") : null],
                ]} />
              ) : <p className="text-muted">{t("notAssigned")}</p>}
              {isOpen && (
                <div className="mt-5">
                  <Form action={assignBooking} submit={t("assign")}>
                    {hidden}
                    <Select label={t("vehicle")} name="vehicle" defaultValue={assigned?.vehicle_id ?? booking.vehicle_id}
                      hint={t("assignVehicleHint")}
                      options={vehicles.map((item) => ({
                        value: item.id,
                        label: `${item.name} (${item.seats})${busyVehicles.has(item.id) ? ` · ${t("busy")}` : item.status !== "active" ? ` · ${t("unavailable")}` : ""}`,
                        disabled: item.status !== "active" || item.seats < booking.passenger_count || busyVehicles.has(item.id),
                      }))} />
                    <Select label={t("driver")} name="driver" defaultValue={assigned?.driver_id ?? ""} empty={t("noDriver")} hint={t("assignDriverHint")}
                      options={(drivers as unknown as DriverRow[]).filter((item) => item.status === "active").map((item) => {
                        const expired = Boolean(item.driver_profiles?.licence_expiry && item.driver_profiles.licence_expiry < tripEnd);
                        const busy = busyDrivers.has(item.id);
                        return { value: item.id, label: `${item.full_name}${busy ? ` · ${t("busy")}` : expired ? ` · ${t("licenceExpires")}` : ""}`, disabled: busy || expired };
                      })} />
                  </Form>
                </div>
              )}
              {["driver_assigned", "driver_accepted", "driver_en_route", "driver_arrived"].includes(status) && <div className="mt-5"><ActionButton action={moveTrip} fields={{ ...fields, status: "trip_started" }} label={t("start")} /></div>}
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
            <Details rows={[
              [t("totalFare"), price == null ? t("quoteNeeded") : show.money(price)],
              [t("paidAmount"), show.money(paid)],
              [t("refundedAmount"), refundedTotal > 0 ? show.money(refundedTotal) : null],
              [t("balance"), price == null ? null : show.money(Math.max(price - paid, 0))],
              [t("dueOnline"), money.due_online != null ? show.money(Number(money.due_online)) : null],
              [t("method"), t(`paymentMethod.${booking.payment_method}`)],
            ]} />
            <p className="mt-2 text-sm text-muted">{t("paymentTrust")}</p>
            {payments.length === 0 ? <div className="mt-4"><Empty>{t("noPayments")}</Empty></div> : (
              <ul className="mt-3 divide-y divide-line">
                {payments.map((item) => {
                  const left = Number(item.amount) - refundedFor(item.id);
                  return (
                    <li key={item.id} className="grid gap-3 py-2.5">
                      <div className="flex justify-between gap-4">
                        <span>
                          {t(`paymentMethod.${item.method}`)} · {show.time(item.created_at)}
                          {item.provider_reference && <span className="block font-mono text-sm text-muted">{item.provider_reference}</span>}
                          {item.note && <span className="block text-sm text-muted">{item.note}</span>}
                        </span>
                        <span className="font-semibold">{show.money(item.amount)}</span>
                      </div>
                      {left > 0 && (
                        <details className="rounded-xl border border-line px-4 py-2">
                          <summary className="cursor-pointer py-1 text-sm">{t("refund")}</summary>
                          <Form action={refundPayment} submit={t("refundAction")} tone="danger" className="mt-3 grid gap-3">
                            <input type="hidden" name="payment" value={item.id} />
                            <Input label={t("refundAmount")} name="amount" inputMode="decimal" defaultValue={String(left)} hint={t("refundMax", { amount: show.money(left) })} />
                            <Input label={t("reason")} name="reason" maxLength={300} />
                          </Form>
                        </details>
                      )}
                    </li>
                  );
                })}
                {refunds.map((item) => (
                  <li key={item.id} className="flex justify-between gap-4 py-2.5">
                    <span>
                      {t("refund")} <Pill status={item.status}>{t(`refundStatus.${item.status}`)}</Pill> · {show.time(item.created_at)}
                      {(item.failure_reason || item.reason) && <span className="block text-sm text-muted">{item.failure_reason ?? item.reason}</span>}
                    </span>
                    <span className="font-semibold">−{show.money(item.amount)}</span>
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

          {orders.length > 0 && (
            <Panel title={t("onlineAttempts")}>
              <ul className="divide-y divide-line">
                {orders.map((item) => (
                  <li key={item.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5">
                    <span><span className="font-mono text-sm">{item.provider_order_id}</span><span className="block text-sm text-muted">{show.time(item.created_at)}</span></span>
                    <span className="flex items-center gap-3"><Pill status={item.status}>{t(`orderStatus.${item.status}`)}</Pill>{show.money(item.amount)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {!isOver && status !== "trip_completed" && (
            <Panel title={t("requestInfo")}>
              <p className="mb-4 text-muted">{t("requestInfoText")}</p>
              <Form action={requestInfo} submit={t("requestInfoAction")} tone="quiet" className="grid gap-3" success={t("requestInfoSent")}>
                {hidden}
                <Area label={t("requestInfoLabel")} name="message" rows={2} maxLength={280} />
              </Form>
            </Panel>
          )}

          <Panel title={t("override")}>
            <p className="mb-4 text-muted">{t("overrideText")}</p>
            <Form action={overrideBooking} submit={t("overrideAction")} tone="danger" className="grid gap-3">
              {hidden}
              <Select label={t("overrideTo")} name="status" empty="—"
                options={["pending", "confirmed", "cancelled", "rejected", "trip_completed"].filter((value) => value !== status).map((value) => ({ value, label: t(`status.${value}`) }))} />
              <Area label={t("overrideReason")} name="reason" rows={2} maxLength={500} hint={t("overrideReasonHint")} />
            </Form>
          </Panel>

          {!isOver && !["trip_completed", "pending", "cancellation_requested"].includes(status) && (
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
