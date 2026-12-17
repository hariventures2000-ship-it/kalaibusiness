import { getTranslations } from "next-intl/server";
import { getVehicleOptions } from "@/lib/data";
import { Checkbox, Input, Select } from "./Form";

export interface DriverRecord {
  id: string; user_id: string | null; full_name: string; phone: string; email: string | null; default_vehicle_id: string | null; is_active: boolean;
}

export async function DriverFields({ driver }: { driver?: DriverRecord }) {
  const t = await getTranslations("driver");
  const vehicles = await getVehicleOptions();
  return (
    <>
      {driver && <input type="hidden" name="id" value={driver.id} />}
      <Input label={t("name")} name="full_name" maxLength={80} autoComplete="off" defaultValue={driver?.full_name} required />
      <Input label={t("phone")} name="phone" type="tel" maxLength={24} autoComplete="off" defaultValue={driver?.phone} required />
      <Input label={t("email")} name="email" type="email" maxLength={254} autoComplete="off" hint={t("emailHint")} defaultValue={driver?.email ?? ""} />
      <Select label={t("vehicle")} name="default_vehicle_id" defaultValue={driver?.default_vehicle_id ?? ""} empty={t("noVehicle")} options={vehicles.map(({ id, name }) => ({ value: id, label: name }))} />
      <Checkbox label={t("isActive")} name="is_active" hint={t("isActiveHint")} defaultChecked={driver?.is_active ?? true} />
    </>
  );
}
