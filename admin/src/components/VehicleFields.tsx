import { getTranslations } from "next-intl/server";
import { need } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { Area, Checkbox, Input, Select } from "./Form";

export interface VehicleRecord {
  id: string; category_id: string; name: string; registration_number: string | null; seats: number; luggage_bags: number | null;
  has_ac: boolean; features: string[]; description_en: string | null; description_ta: string | null; status: string;
  model: string | null; online_booking: boolean; insurance_number: string | null; insurance_expiry: string | null;
  permit_number: string | null; permit_expiry: string | null; fitness_number: string | null; fitness_expiry: string | null;
}

export async function VehicleFields({ vehicle }: { vehicle?: VehicleRecord }) {
  const t = await getTranslations("vehicle");
  const common = await getTranslations("common");
  const supabase = await createClient();
  const categories = need(await supabase.from("vehicle_categories").select("id, name_en, vehicle_group").order("vehicle_group").order("sort_order"));
  return (
    <>
      {vehicle && <input type="hidden" name="id" value={vehicle.id} />}
      <Input label={t("name")} name="name" maxLength={80} defaultValue={vehicle?.name} required />
      <Select label={t("category")} name="category_id" defaultValue={vehicle?.category_id} empty={common("choose")} options={categories.map((item) => ({ value: item.id, label: `${t(`groups.${item.vehicle_group}`)} · ${item.name_en}` }))} />
      <Input label={t("registration")} name="registration_number" maxLength={20} autoComplete="off" defaultValue={vehicle?.registration_number ?? ""} />
      <Input label={t("vehicleModel")} name="model" maxLength={80} autoComplete="off" hint={t("vehicleModelHint")} defaultValue={vehicle?.model ?? ""} />
      <Select label={common("status")} name="status" defaultValue={vehicle?.status ?? "inactive"} hint={t("statusHint")} options={["active", "inactive", "maintenance", "unavailable"].map((value) => ({ value, label: t(`status.${value}`) }))} />
      <Input label={t("seats")} name="seats" inputMode="numeric" hint={t("seatsHint")} defaultValue={vehicle?.seats} required />
      <Input label={t("bags")} name="luggage_bags" inputMode="numeric" defaultValue={vehicle?.luggage_bags ?? ""} />
      <Input label={t("features")} name="features" wide hint={t("featuresHint")} defaultValue={vehicle?.features.join(", ")} />
      <Area label={common("descriptionEn")} name="description_en" maxLength={1000} defaultValue={vehicle?.description_en ?? ""} />
      <Area label={common("descriptionTa")} name="description_ta" lang="ta" maxLength={1500} defaultValue={vehicle?.description_ta ?? ""} />
      <Input label={t("insuranceNumber")} name="insurance_number" maxLength={40} autoComplete="off" defaultValue={vehicle?.insurance_number ?? ""} />
      <Input label={t("insuranceExpiry")} name="insurance_expiry" type="date" hint={t("papersHint")} defaultValue={vehicle?.insurance_expiry ?? ""} />
      <Input label={t("permitNumber")} name="permit_number" maxLength={40} autoComplete="off" defaultValue={vehicle?.permit_number ?? ""} />
      <Input label={t("permitExpiry")} name="permit_expiry" type="date" hint={t("papersHint")} defaultValue={vehicle?.permit_expiry ?? ""} />
      <Input label={t("fitnessNumber")} name="fitness_number" maxLength={40} autoComplete="off" defaultValue={vehicle?.fitness_number ?? ""} />
      <Input label={t("fitnessExpiry")} name="fitness_expiry" type="date" hint={t("papersHint")} defaultValue={vehicle?.fitness_expiry ?? ""} />
      <Checkbox label={t("ac")} name="has_ac" defaultChecked={vehicle?.has_ac} />
      <Checkbox label={t("onlineBooking")} name="online_booking" hint={t("onlineBookingHint")} defaultChecked={vehicle?.online_booking ?? true} />
    </>
  );
}
