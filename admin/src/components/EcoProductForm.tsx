import { getTranslations } from "next-intl/server";
import { saveProduct } from "@/actions/eco";
import { Area, Checkbox, Form, Input, Select } from "./Form";

export interface ProductValues {
  id: string; category_id: string; name_en: string; name_ta: string | null; slug: string; brand: string | null;
  short_description: string | null; description: string | null; material: string | null; product_type: string | null;
  eco_info: string | null; certifications: string | null; manufacturing: string | null; origin_country: string;
  specifications: string | null; keywords: string | null; hsn_code: string | null; gst_rate: number;
  is_featured: boolean; is_best_seller: boolean; is_new_arrival: boolean;
}

/** Everything the store shows about a product. Packs, prices, stock and pictures are managed separately. */
export async function EcoProductForm({ product, categories }: { product?: ProductValues; categories: { id: string; name_en: string; parent_id: string | null }[] }) {
  const t = await getTranslations("eco.product");
  const common = await getTranslations("common");
  const names = new Map(categories.map((row) => [row.id, row.name_en]));
  return (
    <Form action={saveProduct} submit={product ? common("save") : t("create")}>
      {product && <input type="hidden" name="id" value={product.id} />}
      <Input label={t("name")} name="name_en" required maxLength={140} defaultValue={product?.name_en} />
      <Input label={t("nameTa")} name="name_ta" maxLength={200} defaultValue={product?.name_ta ?? ""} />
      <Select label={t("category")} name="category_id" empty={t("chooseCategory")} defaultValue={product?.category_id}
        options={categories.map((row) => ({ value: row.id, label: row.parent_id ? `${names.get(row.parent_id) ?? ""} › ${row.name_en}` : row.name_en }))} />
      <Input label={t("slug")} name="slug" maxLength={90} hint={t("slugHint")} defaultValue={product?.slug} />
      <Input label={t("brand")} name="brand" maxLength={80} defaultValue={product?.brand ?? ""} />
      <Input label={t("type")} name="product_type" maxLength={80} hint={t("typeHint")} defaultValue={product?.product_type ?? ""} />
      <Input label={t("material")} name="material" maxLength={120} hint={t("materialHint")} defaultValue={product?.material ?? ""} />
      <Input label={t("origin")} name="origin_country" required maxLength={60} defaultValue={product?.origin_country ?? "India"} />
      <Area label={t("shortDescription")} name="short_description" rows={2} maxLength={300} hint={t("shortHint")} defaultValue={product?.short_description ?? ""} />
      <Area label={t("description")} name="description" rows={7} maxLength={5000} defaultValue={product?.description ?? ""} />
      <Area label={t("specifications")} name="specifications" rows={5} maxLength={3000} hint={t("specificationsHint")} defaultValue={product?.specifications ?? ""} />
      <Area label={t("ecoInfo")} name="eco_info" rows={3} maxLength={1000} hint={t("ecoInfoHint")} defaultValue={product?.eco_info ?? ""} />
      <Input label={t("certifications")} name="certifications" maxLength={500} defaultValue={product?.certifications ?? ""} />
      <Input label={t("manufacturing")} name="manufacturing" maxLength={500} defaultValue={product?.manufacturing ?? ""} />
      <Input label={t("hsn")} name="hsn_code" inputMode="numeric" maxLength={8} hint={t("hsnHint")} defaultValue={product?.hsn_code ?? ""} />
      <Input label={t("gstRate")} name="gst_rate" type="number" min={0} max={28} step="0.01" required hint={t("gstHint")} defaultValue={product ? String(product.gst_rate) : "5"} />
      <Input label={t("keywords")} name="keywords" maxLength={300} wide hint={t("keywordsHint")} defaultValue={product?.keywords ?? ""} />
      <div className="col-span-full grid gap-1 sm:grid-cols-3">
        <Checkbox label={t("featured")} name="is_featured" defaultChecked={product?.is_featured} />
        <Checkbox label={t("bestSeller")} name="is_best_seller" defaultChecked={product?.is_best_seller} hint={t("bestSellerHint")} />
        <Checkbox label={t("newArrival")} name="is_new_arrival" defaultChecked={product?.is_new_arrival ?? true} />
      </div>
    </Form>
  );
}
