import { getTranslations } from "next-intl/server";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteProduct, deleteProductImage, deleteVariant, saveProductImage, saveVariant, setProductStatus, uploadProductImage } from "@/actions/eco";
import { EcoProductForm, type ProductValues } from "@/components/EcoProductForm";
import { ActionButton, Checkbox, Form, Input, Select, UploadButton } from "@/components/Form";
import { Empty, PageTitle, Panel, Pill } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { isUuid, need } from "@/lib/data";
import { storeLink } from "@/lib/eco";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";
import { mediaUrl } from "@/lib/supabase/config";

interface Variant {
  id: string; sku: string; name: string; size: string | null; pack_size: number | null; price: number; compare_at_price: number | null;
  stock: number; low_stock_threshold: number; min_quantity: number; max_quantity: number | null; weight_grams: number | null;
  dimensions: string | null; color: string | null; barcode: string | null; is_active: boolean; sort_order: number;
  cost: { purchase_cost: number } | null;
}
interface Picture { id: string; path: string; alt: string | null; variant_id: string | null; sort_order: number }

export async function generateMetadata({ params }: PageProps<"/eco/products/[id]">) {
  const { id } = await params;
  if (!isUuid(id)) return {};
  const { data } = await (await createClient()).from("eco_products").select("name_en").eq("id", id).maybeSingle();
  return { title: data?.name_en };
}

export default async function EcoProduct({ params, searchParams }: PageProps<"/eco/products/[id]">) {
  await requireOwner();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const created = (await searchParams).created === "1";
  const [t, common, show, supabase] = await Promise.all([getTranslations("eco"), getTranslations("common"), getShow(), createClient()]);
  const [{ data: product }, categories, variants, pictures] = await Promise.all([
    supabase.from("eco_products").select("*").eq("id", id).maybeSingle(),
    supabase.from("eco_categories").select("id, name_en, parent_id").order("sort_order"),
    supabase.from("eco_product_variants").select("*, cost:eco_variant_costs(purchase_cost)").eq("product_id", id).order("sort_order").order("created_at"),
    supabase.from("eco_product_images").select("id, path, alt, variant_id, sort_order").eq("product_id", id).order("sort_order").order("created_at"),
  ]);
  if (!product) notFound();
  const packs = need(variants) as unknown as Variant[];
  const images = need(pictures) as Picture[];
  const store = product.status === "published" ? storeLink(`/product/${product.slug}`) : "";
  const v = (key: string, values?: Record<string, number>) => t(`variant.${key}`, values);

  const packFields = (pack?: Variant) => (
    <>
      <input type="hidden" name="product_id" value={id} />
      {pack && <input type="hidden" name="id" value={pack.id} />}
      <Input label={v("name")} name="name" required maxLength={80} hint={v("nameHint")} defaultValue={pack?.name} />
      <Input label={v("sku")} name="sku" required maxLength={40} hint={v("skuHint")} defaultValue={pack?.sku} />
      <Input label={v("price")} name="price" type="number" min="0.01" step="0.01" required hint={v("priceHint")} defaultValue={pack ? String(pack.price) : undefined} />
      <Input label={v("compareAt")} name="compare_at_price" type="number" min="0.01" step="0.01" hint={v("compareAtHint")} defaultValue={pack?.compare_at_price != null ? String(pack.compare_at_price) : ""} />
      {pack ? <p className="self-end pb-3 text-muted">{v("stockNow", { count: pack.stock })} <Link href={`/eco/inventory?variant=${pack.id}`} className="link">{v("adjustStock")}</Link></p>
        : <Input label={v("openingStock")} name="stock" type="number" min={0} step={1} hint={v("openingStockHint")} defaultValue="0" />}
      <Input label={v("lowStock")} name="low_stock_threshold" type="number" min={0} step={1} required defaultValue={String(pack?.low_stock_threshold ?? 10)} />
      <Input label={v("packSize")} name="pack_size" type="number" min={1} step={1} hint={v("packSizeHint")} defaultValue={pack?.pack_size != null ? String(pack.pack_size) : ""} />
      <Input label={v("size")} name="size" maxLength={40} hint={v("sizeHint")} defaultValue={pack?.size ?? ""} />
      <Input label={v("minQuantity")} name="min_quantity" type="number" min={1} step={1} required defaultValue={String(pack?.min_quantity ?? 1)} />
      <Input label={v("maxQuantity")} name="max_quantity" type="number" min={1} step={1} defaultValue={pack?.max_quantity != null ? String(pack.max_quantity) : ""} />
      <Input label={v("weight")} name="weight_grams" type="number" min={1} step={1} defaultValue={pack?.weight_grams != null ? String(pack.weight_grams) : ""} />
      <Input label={v("dimensions")} name="dimensions" maxLength={60} hint={v("dimensionsHint")} defaultValue={pack?.dimensions ?? ""} />
      <Input label={v("color")} name="color" maxLength={40} defaultValue={pack?.color ?? ""} />
      <Input label={v("barcode")} name="barcode" maxLength={40} defaultValue={pack?.barcode ?? ""} />
      <Input label={v("cost")} name="purchase_cost" type="number" min={0} step="0.01" hint={v("costHint")} defaultValue={pack?.cost ? String(pack.cost.purchase_cost) : ""} />
      <Input label={v("order")} name="sort_order" type="number" min={0} step={1} required defaultValue={String(pack?.sort_order ?? packs.length)} />
      <Checkbox label={v("active")} name="is_active" defaultChecked={pack?.is_active ?? true} hint={v("activeHint")} />
    </>
  );

  return (
    <>
      <PageTitle
        title={product.name_en}
        text={<><Pill status={product.status}>{t(`product.statuses.${product.status}`)}</Pill> <span className="ml-2">{t("product.updated", { date: show.time(product.updated_at) })}</span></>}
        action={<>
          {store && <a href={store} target="_blank" rel="noopener noreferrer" className="button button-quiet">{t("viewStore")}</a>}
          <Link href="/eco/products" className="button button-quiet">{t("product.back")}</Link>
        </>}
      />
      {created && <p role="status" className="mb-5 rounded-xl border border-[#7be8a4]/45 bg-[#7be8a4]/10 px-4 py-3 text-[#b8f5cf]">{t("product.createdNext")}</p>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-6">
          <Panel title={t("variant.title")}>
            <p className="mb-4 text-muted">{t("variant.text")}</p>
            {packs.length === 0 ? <Empty>{t("variant.none")}</Empty> : (
              <ul className="mb-5 grid gap-3">
                {packs.map((pack) => (
                  <li key={pack.id} className="rounded-xl border border-line">
                    <details>
                      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 p-4">
                        <span className="min-w-0"><span className="font-semibold">{pack.name}</span> <span className="font-mono text-sm text-muted">{pack.sku}</span>
                          {!pack.is_active && <span className="ml-2"><Pill status="inactive">{v("hidden")}</Pill></span>}</span>
                        <span className="flex flex-wrap items-center gap-4 tabular-nums">
                          <span>{show.money(pack.price)}{pack.compare_at_price ? <s className="ml-2 text-sm text-muted">{show.money(pack.compare_at_price)}</s> : null}</span>
                          <span className={pack.stock === 0 ? "text-danger" : pack.stock <= pack.low_stock_threshold ? "text-[#ffcf99]" : "text-muted"}>{v("stockNow", { count: pack.stock })}</span>
                        </span>
                      </summary>
                      <div className="border-t border-line p-4">
                        <Form action={saveVariant} submit={common("save")}>{packFields(pack)}</Form>
                        <div className="mt-4 border-t border-line pt-4"><ActionButton action={deleteVariant} fields={{ id: pack.id }} label={v("delete")} confirm={v("deleteConfirm")} tone="danger" /></div>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
            <details className="rounded-xl border border-dashed border-line" open={packs.length === 0}>
              <summary className="cursor-pointer p-4 font-semibold">{v("add")}</summary>
              <div className="border-t border-line p-4"><Form action={saveVariant} submit={v("add")}>{packFields()}</Form></div>
            </details>
          </Panel>

          <Panel title={t("product.details")}>
            <EcoProductForm product={product as ProductValues} categories={need(categories)} />
          </Panel>
        </div>

        <div className="grid min-w-0 content-start gap-6">
          <Panel title={t("product.publishing")}>
            <p className="mb-4 text-muted">{t(`product.statusHelp.${product.status}`)}</p>
            <div className="grid gap-3">
              {product.status !== "published" && <ActionButton action={setProductStatus} fields={{ id, status: "published" }} label={t("product.publish")} tone="main" />}
              {product.status === "published" && <ActionButton action={setProductStatus} fields={{ id, status: "draft" }} label={t("product.unpublish")} />}
              {product.status !== "archived" && <ActionButton action={setProductStatus} fields={{ id, status: "archived" }} label={t("product.archive")} confirm={t("product.archiveConfirm")} />}
              {product.status === "archived" && <ActionButton action={setProductStatus} fields={{ id, status: "draft" }} label={t("product.restore")} />}
              <ActionButton action={deleteProduct} fields={{ id }} label={t("product.delete")} confirm={t("product.deleteConfirm")} tone="danger" />
            </div>
          </Panel>

          <Panel title={t("image.title")}>
            <p className="mb-4 text-muted">{t("image.text")}</p>
            {images.length === 0 ? <Empty>{t("image.none")}</Empty> : (
              <ul className="mb-4 grid gap-4">
                {images.map((image, index) => (
                  <li key={image.id} className="rounded-xl border border-line p-3">
                    <div className="relative mb-3 aspect-square overflow-hidden rounded-lg bg-white/5">
                      <Image src={mediaUrl(image.path)} alt={image.alt ?? ""} fill sizes="22rem" className="object-cover" />
                      {index === 0 && <span className="absolute top-2 left-2 rounded-full bg-cyan px-2.5 py-0.5 text-sm font-semibold text-ink">{t("image.main")}</span>}
                    </div>
                    <Form action={saveProductImage} submit={common("save")} className="grid gap-3">
                      <input type="hidden" name="id" value={image.id} />
                      <Input label={t("image.alt")} name="alt" maxLength={160} hint={t("image.altHint")} defaultValue={image.alt ?? ""} />
                      {packs.length > 1 && <Select label={t("image.pack")} name="variant_id" empty={t("image.allPacks")} defaultValue={image.variant_id ?? ""} options={packs.map((pack) => ({ value: pack.id, label: pack.name }))} />}
                      {index > 0 && <Checkbox label={t("image.makeMain")} name="primary" />}
                    </Form>
                    <div className="mt-3"><ActionButton action={deleteProductImage} fields={{ id: image.id }} label={t("image.delete")} confirm={t("image.deleteConfirm")} tone="danger" /></div>
                  </li>
                ))}
              </ul>
            )}
            {images.length < 12 && <UploadButton action={uploadProductImage} fields={{ product_id: id }} label={t("image.upload")} accept="image/jpeg,image/png,image/webp" />}
            <p className="mt-2 text-sm text-muted">{t("image.rules")}</p>
          </Panel>
        </div>
      </div>
    </>
  );
}
