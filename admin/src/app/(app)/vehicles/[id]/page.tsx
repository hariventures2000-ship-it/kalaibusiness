import { CircleCheck, CircleX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { archiveVehicle, blockVehicle, deleteVehicle, deleteVehicleImage, savePricing, saveVehicle, unblockVehicle, uploadVehicleImage } from "@/actions/vehicles";
import { ActionButton, Checkbox, Form, Input, Select, UploadButton } from "@/components/Form";
import { Empty, PageTitle, Panel, Pill, Table } from "@/components/ui";
import { VehicleFields, type VehicleRecord } from "@/components/VehicleFields";
import { requireOwner } from "@/lib/access";
import { isUuid, need } from "@/lib/data";
import { getShow, indiaDate } from "@/lib/show";
import { mediaUrl } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

/** Reads a database time range such as ["2026-12-20 03:30:00+00","2026-12-21 03:30:00+00"). */
const readPeriod = (value: string) => (value.match(/\d{4}-[^",)\]]+/g) ?? []).map((item) => new Date(item.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00")));

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("vehicles") };
}

export default async function VehiclePage({ params }: PageProps<"/vehicles/[id]">) {
  await requireOwner();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: vehicle, error } = await supabase.from("vehicles").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!vehicle) notFound();
  const [images, pricing, blocks, driver, trips] = await Promise.all([
    supabase.from("vehicle_images").select("id, path").eq("vehicle_id", id).order("sort_order").order("created_at").then(need),
    supabase.from("vehicle_pricing").select("*").eq("vehicle_id", id).maybeSingle(),
    supabase.from("vehicle_availability").select("id, period, reason").eq("vehicle_id", id).order("period").then(need),
    supabase.from("drivers").select("id, full_name").eq("default_vehicle_id", id).order("full_name").then(need),
    supabase.from("bookings").select("id, reference, contact_name, pickup_location, drop_location, starts_at, status").eq("vehicle_id", id).order("starts_at", { ascending: false }).limit(50).then(need),
  ]);
  if (pricing.error) throw new Error(pricing.error.message);
  const price = pricing.data;
  const fee = price?.extra_fees?.[0] as { label: string; amount: number } | undefined;
  const t = await getTranslations("vehicle");
  const common = await getTranslations("common");
  const booking = await getTranslations("booking");
  const isArchived = Boolean(vehicle.archived_at);
  const show = await getShow();
  const today = indiaDate(new Date());
  const { data: category } = await supabase.from("vehicle_categories").select("is_active").eq("id", vehicle.category_id).maybeSingle();
  const readiness: [string, boolean][] = [
    [t("readyActive"), vehicle.status === "active"],
    [t("readyOnline"), vehicle.online_booking === true],
    [t("readyPricing"), Boolean(price?.is_active)],
    [t("readyCategory"), category?.is_active === true],
    [t("readyPapers"), (!vehicle.insurance_expiry || vehicle.insurance_expiry >= today) && (!vehicle.permit_expiry || vehicle.permit_expiry >= today) && (!vehicle.fitness_expiry || vehicle.fitness_expiry >= today)],
    [t("readyPhoto"), images.length > 0],
  ];
  const amount = (name: string, label: string, hint?: string) => (
    <Input key={name} label={label} name={name} inputMode="decimal" hint={hint} defaultValue={price?.[name] ?? ""} />
  );

  return (
    <>
      <PageTitle title={vehicle.name} action={<Pill status={isArchived ? "inactive" : vehicle.status}>{t(`status.${isArchived ? "archived" : vehicle.status}`)}</Pill>} />
      <div className="grid gap-6">
        {isArchived && (
          <Panel>
            <p className="mb-4">{t("archivedText")}</p>
            <ActionButton action={archiveVehicle} fields={{ id, archive: "no" }} label={t("restore")} tone="main" />
          </Panel>
        )}
        <Panel title={t("readiness")}>
          <p className="mb-3 text-muted">{t("readinessText")}</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {readiness.map(([label, ok]) => (
              <li key={label} className="flex items-center gap-2.5">
                {ok ? <CircleCheck aria-hidden="true" className="size-5 text-[#7be8a4]" /> : <CircleX aria-hidden="true" className="size-5 text-[#ff6b7a]" />}
                <span>{label}</span>
                <span className="sr-only">{ok ? t("ready") : t("notReady")}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title={t("details")}>
          <Form action={saveVehicle} submit={common("save")}><VehicleFields vehicle={vehicle as VehicleRecord} /></Form>
        </Panel>

        <Panel title={t("photos")} action={<UploadButton action={uploadVehicleImage} fields={{ id }} label={t("addPhoto")} accept="image/jpeg,image/png,image/webp" />}>
          <p className="mb-4 text-sm text-muted">{t("photosHint")}</p>
          {images.length === 0 ? <Empty>{t("noPhotos")}</Empty> : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-4">
              {images.map((image, index) => (
                <li key={image.id} className="grid gap-2">
                  <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-navy">
                    <Image src={mediaUrl(image.path)} alt={t("photoAlt", { name: vehicle.name, number: index + 1 })} fill sizes="16rem" className="object-cover" />
                  </div>
                  <ActionButton action={deleteVehicleImage} fields={{ image: image.id }} label={common("delete")} confirm={common("sure")} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div id="pricing" className="min-w-0 scroll-mt-20"><Panel title={t("pricing")}>
          <p className="mb-5 text-muted">{t("pricingText")}</p>
          {price?.model === "per_km" && Number(price.included_km_per_day) > 400 && (
            <p role="alert" className="mb-5 rounded-xl border border-[#ffb86b]/45 bg-[#ffb86b]/10 px-4 py-3">{t("includedKmWarning", { km: Number(price.included_km_per_day) })}</p>
          )}
          <Form action={savePricing} submit={t("savePricing")} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <input type="hidden" name="vehicle_id" value={id} />
            <Select label={t("model")} name="model" defaultValue={price?.model ?? "per_km"} options={["per_km", "hourly", "full_day"].map((value) => ({ value, label: t(`models.${value}`) }))} />
            {amount("rate", t("rate"), t("rateHint"))}
            <Input label={t("baseFare")} name="base_fare" inputMode="decimal" hint={t("baseFareHint")} defaultValue={price?.base_fare ?? 0} />
            <Input label={t("minimum")} name="minimum_charge" inputMode="decimal" defaultValue={price?.minimum_charge ?? 0} />
            {amount("included_km_per_day", t("includedKm"), t("includedKmHint"))}
            {amount("extra_km_rate", t("extraKm"))}
            <Input label={t("allowance")} name="driver_allowance_per_day" inputMode="decimal" defaultValue={price?.driver_allowance_per_day ?? 0} />
            <Input label={t("night")} name="night_charge" inputMode="decimal" hint={t("nightHint")} defaultValue={price?.night_charge ?? 0} />
            {amount("waiting_rate_per_hour", t("waiting"), t("waitingHint"))}
            {amount("toll_charge", t("toll"), t("actualHint"))}
            {amount("parking_charge", t("parking"), t("actualHint"))}
            <Input label={t("perStop")} name="per_stop_charge" inputMode="decimal" hint={t("perStopHint")} defaultValue={price?.per_stop_charge ?? 0} />
            <Input label={t("discount")} name="discount_percent" inputMode="decimal" hint={t("discountHint")} defaultValue={price?.discount_percent ?? 0} />
            <Input label={t("feeLabel")} name="fee_label" maxLength={60} defaultValue={fee?.label ?? ""} />
            <Input label={t("feeAmount")} name="fee_amount" inputMode="decimal" defaultValue={fee?.amount ?? ""} />
            <Checkbox label={t("pricingActive")} name="is_active" hint={t("pricingActiveHint")} defaultChecked={price?.is_active ?? true} />
          </Form>
        </Panel></div>

        <Panel title={t("blocked")}>
          <p className="mb-4 text-muted">{t("blockedText")}</p>
          {blocks.length > 0 && (
            <ul className="mb-5 divide-y divide-line">
              {blocks.map((block) => {
                const [from, to] = readPeriod(block.period);
                return (
                  <li key={block.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span>{show.time(from)} – {show.time(to)}{block.reason && <span className="block text-sm text-muted">{block.reason}</span>}</span>
                    <ActionButton action={unblockVehicle} fields={{ block: block.id }} label={common("delete")} />
                  </li>
                );
              })}
            </ul>
          )}
          <Form action={blockVehicle} submit={t("block")} tone="quiet">
            <input type="hidden" name="vehicle" value={id} />
            <Input label={t("from")} name="from" type="datetime-local" />
            <Input label={t("to")} name="to" type="datetime-local" />
            <Input label={t("blockReason")} name="reason" maxLength={200} wide />
          </Form>
        </Panel>

        <Panel title={t("assignedDriver")}>
          {driver.length === 0 ? <p className="text-muted">{t("noDriver")}</p>
            : <p className="flex flex-wrap gap-4">{driver.map((item) => <Link key={item.id} href={`/drivers/${item.id}`} className="link">{item.full_name}</Link>)}</p>}
        </Panel>

        <Panel title={t("history")}>
          {trips.length === 0 ? <Empty>{t("noHistory")}</Empty> : (
            <Table head={[booking("reference"), booking("customer"), booking("trip"), booking("starts"), booking("statusLabel")]}>
              {trips.map((trip) => (
                <tr key={trip.id}>
                  <td><Link href={`/bookings/${trip.id}`} className="link whitespace-nowrap">{trip.reference}</Link></td>
                  <td>{trip.contact_name}</td>
                  <td>{trip.pickup_location} → {trip.drop_location}</td>
                  <td className="whitespace-nowrap">{show.time(trip.starts_at)}</td>
                  <td><Pill status={trip.status}>{booking(`status.${trip.status}`)}</Pill></td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>

        {!isArchived && (
          <Panel title={t("archiveTitle")}>
            <p className="mb-4 text-muted">{t("archiveText")}</p>
            <ActionButton action={archiveVehicle} fields={{ id, archive: "yes" }} label={t("archive")} confirm={common("sure")} />
          </Panel>
        )}

        <Panel title={t("deleteTitle")}>
          <p className="mb-4 text-muted">{t("deleteText")}</p>
          <ActionButton action={deleteVehicle} fields={{ id }} label={common("delete")} confirm={common("sure")} tone="danger" />
        </Panel>
      </div>
    </>
  );
}
