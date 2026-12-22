import { getTranslations } from "next-intl/server";
import { getVehicleOptions } from "@/lib/data";
import { Input, Select } from "./Form";

export interface DriverRecord {
  id: string; user_id: string | null; full_name: string; phone: string; email: string | null; default_vehicle_id: string | null;
  status: string; status_reason: string | null; employee_code: string | null; experience_years: number | null; verified_at: string | null;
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
      <Input label={t("employeeCode")} name="employee_code" maxLength={30} autoComplete="off" hint={t("employeeCodeHint")} defaultValue={driver?.employee_code ?? ""} />
      <Input label={t("experience")} name="experience_years" type="number" inputMode="numeric" min={0} max={60} defaultValue={driver?.experience_years ?? ""} />
      <Select label={t("vehicle")} name="default_vehicle_id" defaultValue={driver?.default_vehicle_id ?? ""} empty={t("noVehicle")} options={vehicles.map(({ id, name }) => ({ value: id, label: name }))} />
      {!driver && <p className="col-span-full text-sm text-muted">{t("newDriverHint")}</p>}
    </>
  );
}
