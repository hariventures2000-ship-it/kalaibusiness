import { FileText } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteDriverFile, inviteDriver, saveDriver, saveIdentity, uploadDriverFile } from "@/actions/drivers";
import { DriverFields, type DriverRecord } from "@/components/DriverFields";
import { ActionButton, Area, Form, Input, UploadButton } from "@/components/Form";
import { Details, Empty, PageTitle, Panel, Pill, Table } from "@/components/ui";
import { requireAccess } from "@/lib/access";
import { isUuid, need } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

type Trip = { id: string; bookings: { id: string; reference: string; pickup_location: string; drop_location: string; starts_at: string; status: string } };

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("drivers") };
}

export default async function DriverPage({ params }: PageProps<"/drivers/[id]">) {
  const account = await requireAccess("kalai-travels");
  const manages = account.can("drivers");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.from("drivers").select("id, user_id, full_name, phone, email, default_vehicle_id, is_active").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) notFound();
  const driver = data as DriverRecord;

  const t = await getTranslations("driver");
  const booking = await getTranslations("booking");
  const common = await getTranslations("common");
  const show = await getShow();
  const trips = need(await supabase
    .from("booking_assignments").select("id, bookings(id, reference, pickup_location, drop_location, starts_at, status)")
    .eq("driver_id", id).eq("is_active", true).order("created_at", { ascending: false }).limit(30)) as unknown as Trip[];

  // Identity details are loaded only for people who manage drivers; the database also refuses anyone else.
  let identity: { licence_number: string | null; licence_expiry: string | null; address: string | null; photo_path: string | null; document_paths: string[] } | null = null;
  let links: Record<string, string> = {};
  if (manages) {
    const result = await supabase.from("driver_profiles").select("licence_number, licence_expiry, address, photo_path, document_paths").eq("driver_id", id).maybeSingle();
    if (result.error) throw new Error(result.error.message);
    identity = result.data;
    const paths = [identity?.photo_path, ...(identity?.document_paths ?? [])].filter((path): path is string => Boolean(path));
    // Private files: each link works for ten minutes.
    const signed = await Promise.all(paths.map((path) => supabase.storage.from("driver-documents").createSignedUrl(path, 600)));
    links = Object.fromEntries(paths.flatMap((path, index) => (signed[index].data ? [[path, signed[index].data.signedUrl]] : [])));
  }
  const photo = identity?.photo_path && links[identity.photo_path];

  return (
    <>
      <PageTitle title={driver.full_name} action={<Pill status={driver.is_active ? "active" : "inactive"}>{common(driver.is_active ? "active" : "inactive")}</Pill>} />
      <div className="grid gap-6">
        {manages ? (
          <>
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
                <UploadButton action={uploadDriverFile} fields={{ id, kind: "photo" }} label={t("uploadPhoto")} accept="image/jpeg,image/png,image/webp" />
              </div>
              <Form action={saveIdentity} submit={common("save")}>
                <input type="hidden" name="driver_id" value={id} />
                <Input label={t("licence")} name="licence_number" maxLength={40} autoComplete="off" defaultValue={identity?.licence_number ?? ""} />
                <Input label={t("expiry")} name="licence_expiry" type="date" hint={t("expiryHint")} defaultValue={identity?.licence_expiry ?? ""} />
                <Area label={t("address")} name="address" rows={2} maxLength={300} defaultValue={identity?.address ?? ""} />
              </Form>
              <h3 className="title mt-7 mb-3 text-lg">{t("documents")}</h3>
              <ul className="mb-4 divide-y divide-line empty:hidden">
                {identity?.document_paths.map((path, index) => (
                  <li key={path} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    {links[path]
                      ? <a href={links[path]} target="_blank" rel="noopener noreferrer" className="link flex items-center gap-2"><FileText aria-hidden="true" className="size-4" /> {t("document", { number: index + 1 })}</a>
                      : <span>{t("document", { number: index + 1 })}</span>}
                    <ActionButton action={deleteDriverFile} fields={{ id, path }} label={common("delete")} confirm={common("sure")} />
                  </li>
                ))}
              </ul>
              <UploadButton action={uploadDriverFile} fields={{ id, kind: "document" }} label={t("uploadDocument")} accept="image/jpeg,image/png,image/webp,application/pdf" />
              <p className="mt-2 text-sm text-muted">{t("documentHint")}</p>
            </Panel>
          </>
        ) : (
          <Panel title={t("details")}><Details rows={[[t("phone"), driver.phone], [t("email"), driver.email]]} /></Panel>
        )}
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
      </div>
    </>
  );
}
