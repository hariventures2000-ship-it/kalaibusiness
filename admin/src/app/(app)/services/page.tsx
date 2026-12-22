import { getTranslations } from "next-intl/server";
import { Offerings } from "@/components/Offerings";
import { PageTitle, Tabs } from "@/components/ui";
import { requireOwner } from "@/lib/access";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("services") };
}

export default async function ServicesPage() {
  await requireOwner();
  const t = await getTranslations("offering");
  const nav = await getTranslations("nav");
  return (
    <>
      <PageTitle title={nav("services")} text={t("servicesText")} />
      <Tabs label={nav("services")} items={[{ href: "/services", label: nav("services"), current: true }, { href: "/projects", label: nav("projects") }]} />
      <Offerings kind="service" />
    </>
  );
}
