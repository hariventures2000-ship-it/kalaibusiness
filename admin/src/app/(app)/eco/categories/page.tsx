import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { deleteCategory, saveCategory, uploadCategoryImage } from "@/actions/eco";
import { ActionButton, Area, Checkbox, Form, Input, Select, UploadButton } from "@/components/Form";
import { Empty, PageTitle, Panel, Pill } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { need } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { mediaUrl } from "@/lib/supabase/config";

export async function generateMetadata() {
  return { title: (await getTranslations("eco.tabs"))("categories") };
}

interface Category {
  id: string; parent_id: string | null; slug: string; name_en: string; name_ta: string | null; description: string | null;
  image_path: string | null; is_active: boolean; sort_order: number; products: { count: number }[];
}

export default async function EcoCategories() {
  await requireOwner();
  const [t, common, supabase] = await Promise.all([getTranslations("eco.category"), getTranslations("common"), createClient()]);
  const rows = need(await supabase.from("eco_categories").select("*, products:eco_products(count)").order("sort_order").order("name_en")) as unknown as Category[];
  const top = rows.filter((row) => !row.parent_id);
  const grouped = top.flatMap((row) => [row, ...rows.filter((child) => child.parent_id === row.id)]);
  // Anything deeper than one level still shows, at the end.
  const ordered = [...grouped, ...rows.filter((row) => !grouped.includes(row))];
  const parents = (self?: string) => top.filter((row) => row.id !== self).map((row) => ({ value: row.id, label: row.name_en }));

  const fields = (row?: Category) => (
    <>
      {row && <input type="hidden" name="id" value={row.id} />}
      <Input label={t("name")} name="name_en" required maxLength={80} defaultValue={row?.name_en} />
      <Input label={t("nameTa")} name="name_ta" maxLength={120} defaultValue={row?.name_ta ?? ""} />
      <Select label={t("parent")} name="parent_id" empty={t("noParent")} defaultValue={row?.parent_id ?? ""} options={parents(row?.id)} />
      <Input label={t("slug")} name="slug" maxLength={80} hint={t("slugHint")} defaultValue={row?.slug} />
      <Area label={t("description")} name="description" rows={2} maxLength={500} defaultValue={row?.description ?? ""} />
      <Input label={t("order")} name="sort_order" type="number" min={0} step={1} required defaultValue={String(row?.sort_order ?? rows.length + 1)} />
      <Checkbox label={t("active")} name="is_active" defaultChecked={row?.is_active ?? true} hint={t("activeHint")} />
    </>
  );

  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Panel>
          {ordered.length === 0 ? <Empty>{t("none")}</Empty> : (
            <ul className="grid gap-3">
              {ordered.map((row) => (
                <li key={row.id} className={`rounded-xl border border-line ${row.parent_id ? "sm:ml-8" : ""}`}>
                  <details>
                    <summary className="flex cursor-pointer flex-wrap items-center gap-3 p-4">
                      {row.image_path ? <Image src={mediaUrl(row.image_path)} alt="" width={44} height={44} className="size-11 rounded-lg object-cover" />
                        : <span aria-hidden="true" className="size-11 rounded-lg border border-dashed border-line" />}
                      <span className="min-w-0 grow"><span className="font-semibold">{row.name_en}</span>
                        <span className="block text-sm text-muted">/{row.slug} · {t("products", { count: row.products[0]?.count ?? 0 })}</span></span>
                      {!row.is_active && <Pill status="inactive">{t("hidden")}</Pill>}
                    </summary>
                    <div className="grid gap-4 border-t border-line p-4">
                      <Form action={saveCategory} submit={common("save")}>{fields(row)}</Form>
                      <div className="flex flex-wrap gap-3 border-t border-line pt-4">
                        <UploadButton action={uploadCategoryImage} fields={{ id: row.id }} label={row.image_path ? t("replaceImage") : t("addImage")} accept="image/jpeg,image/png,image/webp" />
                        <ActionButton action={deleteCategory} fields={{ id: row.id }} label={t("delete")} confirm={t("deleteConfirm")} tone="danger" />
                      </div>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={t("add")}>
          <Form action={saveCategory} submit={t("add")} className="grid gap-4">{fields()}</Form>
        </Panel>
      </div>
    </>
  );
}
