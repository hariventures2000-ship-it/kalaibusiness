import { getTranslations } from "next-intl/server";
import { saveDriver } from "@/actions/drivers";
import { DriverFields } from "@/components/DriverFields";
import { Form } from "@/components/Form";
import { PageTitle, Panel } from "@/components/ui";
import { requireAccess } from "@/lib/access";

export default async function NewDriverPage() {
  await requireAccess("drivers");
  const t = await getTranslations("driver");
  return (
    <>
      <PageTitle title={t("add")} text={t("addText")} />
      <Panel><Form action={saveDriver} submit={t("add")}><DriverFields /></Form></Panel>
    </>
  );
}
