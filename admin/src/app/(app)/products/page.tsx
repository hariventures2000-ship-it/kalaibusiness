import { getTranslations } from "next-intl/server";
import { Offerings } from "@/components/Offerings";
import { PageTitle } from "@/components/ui";
import { requireOwner } from "@/lib/access";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("products") };
}

export default async function ProductsPage() {
  await requireOwner();
  const t = await getTranslations("offering");
  const nav = await getTranslations("nav");
  return (
    <>
      <PageTitle title={nav("products")} text={t("productsText")} />
      <Offerings kind="product" />
    </>
  );
}
