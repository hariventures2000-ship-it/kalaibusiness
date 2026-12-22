import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { deleteOffering, saveOffering, uploadOfferingImage } from "@/actions/content";
import { businessNames, businessSlugs, getBusiness, type BusinessSlug } from "@/lib/access";
import { need } from "@/lib/data";
import { getShow } from "@/lib/show";
import { mediaUrl } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { ActionButton, Area, Checkbox, Form, Input, Select, UploadButton } from "./Form";
import { Empty, Panel, Pill } from "./ui";

interface Offering {
  id: string; business_slug: BusinessSlug; name_en: string; name_ta: string | null; description_en: string | null; description_ta: string | null;
  price_note: string | null; image_path: string | null; sort_order: number; is_active: boolean; category: string | null; sizes: string | null;
  specifications: string | null; price: number | null; price_unit: string | null; stock_status: string | null;
}
const stock = ["in_stock", "limited", "out_of_stock", "made_to_order"];

/** The products or services of the chosen business, with everything needed to edit them. */
export async function Offerings({ kind }: { kind: "product" | "service" }) {
  const business = await getBusiness();
  const t = await getTranslations("offering");
  const common = await getTranslations("common");
  const show = await getShow();
  const supabase = await createClient();
  let query = supabase.from("business_services").select("*").eq("kind", kind).order("business_slug").order("sort_order").order("name_en");
  if (business) query = query.eq("business_slug", business);
  const items = (await query.then(need)) as Offering[];

  const fields = (item?: Offering) => (
    <>
      {item && <input type="hidden" name="id" value={item.id} />}
      <input type="hidden" name="kind" value={kind} />
      {item
        ? <input type="hidden" name="business_slug" value={item.business_slug} />
        : <Select label={t("business")} name="business_slug" wide defaultValue={business ?? (kind === "product" ? "kalai-eco-plates" : "")} empty={common("choose")} options={businessSlugs.map((value) => ({ value, label: businessNames[value] }))} />}
      <Input label={common("nameEn")} name="name_en" maxLength={120} defaultValue={item?.name_en} />
      <Input label={common("nameTa")} name="name_ta" lang="ta" maxLength={160} defaultValue={item?.name_ta ?? ""} />
      <Input label={t("category")} name="category" maxLength={80} hint={t("categoryHint")} defaultValue={item?.category ?? ""} />
      {kind === "product" && (
        <>
          <Input label={t("sizes")} name="sizes" maxLength={200} hint={t("sizesHint")} defaultValue={item?.sizes ?? ""} />
          <Input label={t("amount")} name="price" inputMode="decimal" hint={t("amountHint")} defaultValue={item?.price ?? ""} />
          <Input label={t("unit")} name="price_unit" maxLength={40} hint={t("unitHint")} defaultValue={item?.price_unit ?? ""} />
          <Select label={t("stock")} name="stock_status" defaultValue={item?.stock_status ?? ""} empty={t("stockNone")} options={stock.map((value) => ({ value, label: t(`stockStatus.${value}`) }))} />
        </>
      )}
      <Input label={t("price")} name="price_note" maxLength={120} hint={t("priceHint")} defaultValue={item?.price_note ?? ""} />
      {kind === "product" && <Area label={t("specifications")} name="specifications" maxLength={1500} defaultValue={item?.specifications ?? ""} />}
      <Area label={common("descriptionEn")} name="description_en" maxLength={1000} defaultValue={item?.description_en ?? ""} />
      <Area label={common("descriptionTa")} name="description_ta" lang="ta" maxLength={1500} defaultValue={item?.description_ta ?? ""} />
      <Input label={common("order")} name="sort_order" inputMode="numeric" defaultValue={item?.sort_order ?? 0} />
      <Checkbox label={common("visible")} name="is_active" defaultChecked={item?.is_active ?? true} />
    </>
  );

  return (
    <Panel>
      {items.length === 0 ? <Empty>{t("empty")}</Empty> : (
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.id}>
              <details className="py-1">
                <summary className="flex min-h-12 flex-wrap items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="font-semibold">{item.name_en}</span>
                    <span className="block text-sm text-muted">
                      {[businessNames[item.business_slug], item.category, item.price !== null && `${show.money(item.price)}${item.price_unit ? ` / ${item.price_unit}` : ""}`].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-3">
                    {item.stock_status && <Pill status={item.stock_status}>{t(`stockStatus.${item.stock_status}`)}</Pill>}
                    {!item.is_active && <Pill status="inactive">{common("hidden")}</Pill>}
                    <span className="link">{common("edit")}</span>
                  </span>
                </summary>
                <div className="grid gap-5 py-4">
                  <div className="flex flex-wrap items-center gap-4">
                    {item.image_path && (
                      <div className="relative h-24 w-40 overflow-hidden rounded-xl">
                        <Image src={mediaUrl(item.image_path)} alt={item.name_en} fill sizes="10rem" className="object-cover" />
                      </div>
                    )}
                    <UploadButton action={uploadOfferingImage} fields={{ id: item.id, business: item.business_slug }} label={t("photo")} accept="image/jpeg,image/png,image/webp" />
                  </div>
                  <Form action={saveOffering} submit={common("save")}>{fields(item)}</Form>
                  <ActionButton action={deleteOffering} fields={{ id: item.id, business: item.business_slug }} label={common("delete")} confirm={common("sure")} />
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      <details className="mt-5 rounded-xl border border-dashed border-line p-4">
        <summary className="link">{t(kind === "product" ? "addProduct" : "addService")}</summary>
        <div className="mt-4"><Form action={saveOffering} submit={common("add")}>{fields()}</Form></div>
      </details>
    </Panel>
  );
}
