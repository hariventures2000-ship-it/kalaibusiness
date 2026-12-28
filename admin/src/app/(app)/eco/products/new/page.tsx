import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { EcoProductForm } from "@/components/EcoProductForm";
import { PageTitle, Panel } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { need } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("eco.product"))("add") };
}

/** A new product starts as a draft. Packs and pictures are added next, then it can be published. */
export default async function NewProduct() {
  await requireOwner();
  const t = await getTranslations("eco.product");
  const supabase = await createClient();
  const categories = need(await supabase.from("eco_categories").select("id, name_en, parent_id").order("sort_order"));
  return (
    <>
      <PageTitle title={t("add")} text={t("addText")} action={<Link href="/eco/products" className="button button-quiet">{t("back")}</Link>} />
      <Panel>{categories.length === 0 ? <p>{t("needCategory")} <Link href="/eco/categories" className="link">{t("openCategories")}</Link></p> : <EcoProductForm categories={categories} />}</Panel>
    </>
  );
}
