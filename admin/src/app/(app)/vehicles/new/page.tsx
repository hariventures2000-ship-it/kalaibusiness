import { getTranslations } from "next-intl/server";
import { saveVehicle } from "@/actions/vehicles";
import { Form } from "@/components/Form";
import { PageTitle, Panel } from "@/components/ui";
import { VehicleFields } from "@/components/VehicleFields";
import { requireAccess } from "@/lib/access";

export default async function NewVehiclePage() {
  await requireAccess("kalai-travels");
  const t = await getTranslations("vehicle");
  return (
    <>
      <PageTitle title={t("add")} text={t("addText")} />
      <Panel><Form action={saveVehicle} submit={t("add")}><VehicleFields /></Form></Panel>
    </>
  );
}
