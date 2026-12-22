import { CircleCheck, CircleX, FileText } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  deleteDriverDocument, inviteDriver, reviewDriverDocument, saveDriver, saveIdentity, setDriverStatus, uploadDriverDocument, uploadDriverPhoto,
} from "@/actions/drivers";
import { DriverFields, type DriverRecord } from "@/components/DriverFields";
import { ActionButton, Area, Form, Input, Select, UploadButton } from "@/components/Form";
import { Empty, PageTitle, Panel, Pill, Table } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { isUuid, need } from "@/lib/data";
import { documentKinds, driverStatuses } from "@/lib/driver-options";
import { getShow, indiaDate } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

type Trip = {
  id: string; period: string;
  bookings: { id: string; reference: string; pickup_location: string; drop_location: string; starts_at: string; status: string; distance_km: number | null };
};
type Document = {
  id: string; kind: string; file_path: string; expires_on: string | null; status: string; review_note: string | null; reviewed_at: string | null; created_at: string;
};
type Identity = {
  licence_number: string | null; licence_expiry: string | null; address: string | null; photo_path: string | null;
  date_of_birth: string | null; emergency_contact_name: string | null; emergency_contact_phone: string | null;
};
type Decline = { id: number; reason: string | null; created_at: string; bookings: { id: string; reference: string } | null };

const ACTIVE = ["driver_assigned", "driver_accepted", "driver_en_route", "driver_arrived", "trip_started"];

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("drivers") };
}

export default async function DriverPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.from("drivers")
    .select("id, user_id, full_name, phone, email, default_vehicle_id, status, status_reason, employee_code, experience_years, verified_at")
    .eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) notFound();
  const driver = data as DriverRecord;

  const t = await getTranslations("driver");
  const booking = await getTranslations("booking");
  const common = await getTranslations("common");
  const show = await getShow();
  const [trips, declines] = await Promise.all([
    supabase.from("booking_assignments")
      .select("id, period, bookings(id, reference, pickup_location, drop_location, starts_at, status, distance_km)")
      .eq("driver_id", id).eq("is_active", true).order("created_at", { ascending: false }).limit(100),
    supabase.from("assignment_declines").select("id, reason, created_at, bookings(id, reference)").eq("driver_id", id).order("created_at", { ascending: false }).limit(20),
  ]).then(([a, b]) => [need(a) as unknown as Trip[], need(b) as unknown as Decline[]] as const);

  const [profile, papers] = await Promise.all([
    supabase.from("driver_profiles")
      .select("licence_number, licence_expiry, address, photo_path, date_of_birth, emergency_contact_name, emergency_contact_phone")
      .eq("driver_id", id).maybeSingle(),
    supabase.from("driver_documents").select("id, kind, file_path, expires_on, status, review_note, reviewed_at, created_at")
      .eq("driver_id", id).order("created_at", { ascending: false }),
  ]);
  if (profile.error) throw new Error(profile.error.message);
  const identity = profile.data as Identity | null;
  const documents = need(papers) as Document[];
  const paths = [identity?.photo_path, ...documents.map((item) => item.file_path)].filter((path): path is string => Boolean(path));
  // Private files: each link works for ten minutes.
  const signed = paths.length ? await supabase.storage.from("driver-documents").createSignedUrls(paths, 600) : { data: [] };
  const links: Record<string, string> = Object.fromEntries((signed.data ?? []).flatMap((item) => (item.signedUrl && item.path ? [[item.path, item.signedUrl]] : [])));
  const photo = identity?.photo_path && links[identity.photo_path];

  const today = indiaDate(new Date());
  const licenceValid = Boolean(identity?.licence_expiry && identity.licence_expiry >= today);
  const licenceApproved = documents.some((item) => item.kind === "licence" && item.status === "approved");
  const checks: [string, boolean][] = [
    [t("checkLicenceNumber"), Boolean(identity?.licence_number)],
    [t("checkLicenceExpiry"), licenceValid],
    [t("checkLicenceDocument"), licenceApproved],
    [t("checkAccount"), Boolean(driver.user_id)],
  ];
  const completed = trips.filter((trip) => trip.bookings.status === "trip_completed");
  const now = new Date().toISOString();
  const upcoming = trips.filter((trip) => ACTIVE.includes(trip.bookings.status) && trip.bookings.starts_at > now);
  const active = trips.filter((trip) => ["driver_en_route", "driver_arrived", "trip_started"].includes(trip.bookings.status));
  const km = completed.reduce((sum, trip) => sum + (trip.bookings.distance_km ?? 0), 0);

  return (
    <>
      <PageTitle title={driver.full_name} text={driver.employee_code ?? undefined} action={<Pill status={driver.status}>{t(`status.${driver.status}`)}</Pill>} />
      <div className="grid gap-6">
        <Panel title={t("performance")}>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {[
              [t("completedTrips"), show.count(completed.length)],
              [t("upcomingTrips"), show.count(upcoming.length)],
              [t("activeTrips"), show.count(active.length)],
              [t("declines"), show.count(declines.length)],
              [t("kmDriven"), `${show.count(km)} km`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-line p-3">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="title mt-1 text-xl">{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel title={t("verification")}>
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <ul className="grid gap-2">
                {checks.map(([label, ok]) => (
                  <li key={label} className="flex items-center gap-2.5">
                    {ok ? <CircleCheck aria-hidden="true" className="size-5 text-[#7be8a4]" /> : <CircleX aria-hidden="true" className="size-5 text-[#ff6b7a]" />}
                    <span>{label}</span>
                    <span className="sr-only">{ok ? t("done") : t("missing")}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-muted">{t("verificationText")}</p>
              {driver.status_reason && <p className="mt-3"><span className="text-muted">{t("statusReason")}:</span> {driver.status_reason}</p>}
              {driver.verified_at && <p className="mt-1 text-sm text-muted">{t("verifiedOn", { date: show.date(driver.verified_at) })}</p>}
            </div>
            <Form action={setDriverStatus} submit={t("changeStatus")} className="grid gap-4">
              <input type="hidden" name="id" value={id} />
              <Select label={t("statusLabel")} name="status" defaultValue={driver.status} options={driverStatuses.map((value) => ({ value, label: t(`status.${value}`) }))} />
              <Area label={t("statusReasonLabel")} name="reason" rows={2} maxLength={300} hint={t("statusReasonHint")} />
            </Form>
          </div>
        </Panel>

        <Panel title={t("details")}><Form action={saveDriver} submit={common("save")}><DriverFields driver={driver} /></Form></Panel>

        <Panel title={t("account")}>
          {driver.user_id ? <p>{t("accountLinked")}</p> : (
            <div className="grid gap-4">
              <p className="text-muted">{driver.email ? t("inviteText", { email: driver.email }) : t("inviteNeedsEmail")}</p>
              {driver.email && <ActionButton action={inviteDriver} fields={{ id }} label={t("invite")} tone="main" />}
            </div>
          )}
        </Panel>

        <Panel title={t("identity")}>
          <p className="mb-5 text-muted">{t("identityText")}</p>
          <div className="mb-6 flex flex-wrap items-center gap-5">
            {photo ? (
              // A signed, short-lived address must not be stored by the image optimizer.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt={t("photoOf", { name: driver.full_name })} width={96} height={96} className="size-24 rounded-2xl object-cover" />
            ) : <span aria-hidden="true" className="title grid size-24 place-items-center rounded-2xl bg-violet-deep text-3xl">{driver.full_name.slice(0, 1)}</span>}
            <UploadButton action={uploadDriverPhoto} fields={{ id }} label={t("uploadPhoto")} accept="image/jpeg,image/png,image/webp" />
          </div>
          <Form action={saveIdentity} submit={common("save")}>
            <input type="hidden" name="driver_id" value={id} />
            <Input label={t("licence")} name="licence_number" maxLength={40} autoComplete="off" defaultValue={identity?.licence_number ?? ""} />
            <Input label={t("expiry")} name="licence_expiry" type="date" hint={t("expiryHint")} defaultValue={identity?.licence_expiry ?? ""} />
            <Input label={t("dateOfBirth")} name="date_of_birth" type="date" defaultValue={identity?.date_of_birth ?? ""} />
            <Area label={t("address")} name="address" rows={2} maxLength={300} defaultValue={identity?.address ?? ""} />
            <Input label={t("emergencyName")} name="emergency_contact_name" maxLength={80} autoComplete="off" defaultValue={identity?.emergency_contact_name ?? ""} />
            <Input label={t("emergencyPhone")} name="emergency_contact_phone" type="tel" maxLength={24} autoComplete="off" defaultValue={identity?.emergency_contact_phone ?? ""} />
          </Form>
        </Panel>

        <Panel title={t("documents")}>
          <p className="mb-4 text-muted">{t("documentsText")}</p>
          {documents.length === 0 ? <Empty>{t("noDocuments")}</Empty> : (
            <ul className="mb-6 divide-y divide-line">
              {documents.map((item) => (
                <li key={item.id} className="grid gap-3 py-4">
                  <div className="flex flex-wrap items-center gap-3">
                    {links[item.file_path]
                      ? <a href={links[item.file_path]} target="_blank" rel="noopener noreferrer" className="link flex items-center gap-2"><FileText aria-hidden="true" className="size-4" /> {t(`kind.${item.kind}`)}</a>
                      : <span className="flex items-center gap-2"><FileText aria-hidden="true" className="size-4" /> {t(`kind.${item.kind}`)}</span>}
                    <Pill status={item.status}>{t(`docStatus.${item.status}`)}</Pill>
                    {item.expires_on && (
                      <span className="text-sm text-muted">
                        {t("docExpires", { date: show.date(item.expires_on) })} {item.expires_on < today && <Pill status="expired">{t("expired")}</Pill>}
                      </span>
                    )}
                    <span className="text-sm text-muted">{t("uploadedOn", { date: show.date(item.created_at) })}</span>
                  </div>
                  {item.review_note && <p className="text-[0.95rem] text-muted">{t("reviewNote")}: {item.review_note}</p>}
                  <div className="flex flex-wrap items-start gap-3">
                    {item.status !== "approved" && <ActionButton action={reviewDriverDocument} fields={{ id: item.id, status: "approved" }} label={t("approveDocument")} tone="main" />}
                    {item.status !== "rejected" && (
                      <Form action={reviewDriverDocument} submit={t("rejectDocument")} tone="danger" className="flex flex-wrap items-end gap-3" success={t("documentRejected")}>
                        <input type="hidden" name="id" value={item.id} />
                        <input type="hidden" name="status" value="rejected" />
                        <Input label={<span className="sr-only">{t("rejectReason")}</span>} name="note" maxLength={300} placeholder={t("rejectReason")} />
                      </Form>
                    )}
                    <ActionButton action={deleteDriverDocument} fields={{ id: item.id }} label={common("delete")} confirm={common("sure")} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <h3 className="title mb-3 text-lg">{t("uploadDocument")}</h3>
          <Form action={uploadDriverDocument} submit={t("uploadDocument")} success={t("documentUploaded")}>
            <input type="hidden" name="id" value={id} />
            <Select label={t("documentKind")} name="kind" defaultValue="licence" options={documentKinds.map((value) => ({ value, label: t(`kind.${value}`) }))} />
            <Input label={t("documentExpiry")} name="expires_on" type="date" />
            <Input label={t("documentFile")} name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hint={t("documentHint")} wide />
          </Form>
        </Panel>

        <Panel title={t("trips")}>
          {trips.length === 0 ? <Empty>{t("noTrips")}</Empty> : (
            <Table head={[booking("reference"), booking("trip"), booking("starts"), booking("statusLabel")]}>
              {trips.map(({ id: key, bookings: trip }) => (
                <tr key={key}>
                  <td><Link href={`/bookings/${trip.id}`} className="link whitespace-nowrap">{trip.reference}</Link></td>
                  <td>{trip.pickup_location} → {trip.drop_location}</td>
                  <td className="whitespace-nowrap">{show.time(trip.starts_at)}</td>
                  <td><Pill status={trip.status}>{booking(`status.${trip.status}`)}</Pill></td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>

        {declines.length > 0 && (
          <Panel title={t("declinedTrips")}>
            <ul className="divide-y divide-line">
              {declines.map((item) => (
                <li key={item.id} className="py-3">
                  {item.bookings ? <Link href={`/bookings/${item.bookings.id}`} className="link">{item.bookings.reference}</Link> : "–"}
                  <span className="ml-3 text-sm text-muted">{show.time(item.created_at)}</span>
                  {item.reason && <p className="text-muted">{item.reason}</p>}
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
}
