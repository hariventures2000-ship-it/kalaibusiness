import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { notFound } from "next/navigation";
import { blockVehicle, deleteVehicle, deleteVehicleImage, savePricing, saveVehicle, unblockVehicle, uploadVehicleImage } from "@/actions/vehicles";
import { ActionButton, Checkbox, Form, Input, Select, UploadButton } from "@/components/Form";
import { Empty, PageTitle, Panel, Pill } from "@/components/ui";
import { VehicleFields, type VehicleRecord } from "@/components/VehicleFields";
import { requireAccess } from "@/lib/access";
import { isUuid, need } from "@/lib/data";
import { getShow } from "@/lib/show";
import { mediaUrl } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

/** Reads a database time range such as ["2026-12-20 03:30:00+00","2026-12-21 03:30:00+00"). */
const readPeriod = (value: string) => (value.match(/\d{4}-[^",)\]]+/g) ?? []).map((item) => new Date(item.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00")));

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("vehicles") };
}

export default async function VehiclePage({ params }: PageProps<"/vehicles/[id]">) {
  await requireAccess("kalai-travels");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: vehicle, error } = await supabase.from("vehicles").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!vehicle) notFound();
  const [images, pricing, blocks] = await Promise.all([
    supabase.from("vehicle_images").select("id, path").eq("vehicle_id", id).order("sort_order").order("created_at").then(need),
    supabase.from("vehicle_pricing").select("*").eq("vehicle_id", id).maybeSingle(),
    supabase.from("vehicle_availability").select("id, period, reason").eq("vehicle_id", id).order("period").then(need),
  ]);
  if (pricing.error) throw new Error(pricing.error.message);
  const price = pricing.data;
  const fee = price?.extra_fees?.[0] as { label: string; amount: number } | undefined;
  const t = await getTranslations("vehicle");
  const common = await getTranslations("common");
  const show = await getShow();
  const amount = (name: string, label: string, hint?: string) => (
    <Input key={name} label={label} name={name} inputMode="decimal" hint={hint} defaultValue={price?.[name] ?? ""} />
  );

  return (
    <>
      <PageTitle title={vehicle.name} action={<Pill status={vehicle.status}>{t(`status.${vehicle.status}`)}</Pill>} />
      <div className="grid gap-6">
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

        <Panel title={t("pricing")}>
          <p className="mb-5 text-muted">{t("pricingText")}</p>
          <Form action={savePricing} submit={t("savePricing")} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <input type="hidden" name="vehicle_id" value={id} />
            <Select label={t("model")} name="model" defaultValue={price?.model ?? "per_km"} options={["per_km", "hourly", "full_day"].map((value) => ({ value, label: t(`models.${value}`) }))} />
            {amount("rate", t("rate"), t("rateHint"))}
            <Input label={t("minimum")} name="minimum_charge" inputMode="decimal" defaultValue={price?.minimum_charge ?? 0} />
            {amount("included_km_per_day", t("includedKm"), t("includedKmHint"))}
            {amount("extra_km_rate", t("extraKm"))}
            <Input label={t("allowance")} name="driver_allowance_per_day" inputMode="decimal" defaultValue={price?.driver_allowance_per_day ?? 0} />
            <Input label={t("night")} name="night_charge" inputMode="decimal" hint={t("nightHint")} defaultValue={price?.night_charge ?? 0} />
            {amount("waiting_rate_per_hour", t("waiting"), t("waitingHint"))}
            {amount("toll_charge", t("toll"), t("actualHint"))}
            {amount("parking_charge", t("parking"), t("actualHint"))}
            <Input label={t("feeLabel")} name="fee_label" maxLength={60} defaultValue={fee?.label ?? ""} />
            <Input label={t("feeAmount")} name="fee_amount" inputMode="decimal" defaultValue={fee?.amount ?? ""} />
            <Checkbox label={t("pricingActive")} name="is_active" hint={t("pricingActiveHint")} defaultChecked={price?.is_active ?? true} />
          </Form>
        </Panel>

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

        <Panel title={t("deleteTitle")}>
          <p className="mb-4 text-muted">{t("deleteText")}</p>
          <ActionButton action={deleteVehicle} fields={{ id }} label={common("delete")} confirm={common("sure")} tone="danger" />
        </Panel>
      </div>
    </>
  );
}
