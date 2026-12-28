import { getTranslations } from "next-intl/server";
import { deleteCoupon, saveCoupon } from "@/actions/eco";
import { ActionButton, Area, Checkbox, Form, Input, Select } from "@/components/Form";
import { Empty, PageTitle, Panel, Pill } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { need } from "@/lib/data";
import { nowMs } from "@/lib/eco";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("eco.tabs"))("coupons") };
}

interface Coupon {
  id: string; code: string; description: string | null; kind: "percent" | "fixed" | "free_shipping"; value: number; min_order: number;
  max_discount: number | null; starts_at: string | null; ends_at: string | null; usage_limit: number | null; per_customer_limit: number | null;
  category_ids: string[]; product_ids: string[]; is_active: boolean; used_count: number;
}

/** India time as a datetime-local field expects it. */
const local = (value: string | null) => (value ? new Date(new Date(value).getTime() + 5.5 * 3600_000).toISOString().slice(0, 16) : "");

export default async function EcoCoupons() {
  await requireOwner();
  const [t, common, show, supabase] = await Promise.all([getTranslations("eco.coupon"), getTranslations("common"), getShow(), createClient()]);
  const [coupons, categories, products] = await Promise.all([
    supabase.from("eco_coupons").select("*").order("created_at", { ascending: false }),
    supabase.from("eco_categories").select("id, name_en").order("sort_order"),
    supabase.from("eco_products").select("id, name_en").neq("status", "archived").order("name_en").limit(500),
  ]);
  const rows = need(coupons) as Coupon[];
  const now = nowMs();
  const state = (row: Coupon) =>
    !row.is_active ? "inactive" : row.ends_at && Date.parse(row.ends_at) <= now ? "expired" : row.usage_limit && row.used_count >= row.usage_limit ? "expired"
      : row.starts_at && Date.parse(row.starts_at) > now ? "planned" : "active";
  const describe = (row: Coupon) =>
    row.kind === "percent" ? t("percentOff", { value: Number(row.value) }) : row.kind === "fixed" ? t("amountOff", { amount: show.money(row.value) }) : t("freeShipping");

  const fields = (row?: Coupon) => (
    <>
      {row && <input type="hidden" name="id" value={row.id} />}
      <Input label={t("code")} name="code" required maxLength={30} hint={t("codeHint")} defaultValue={row?.code} />
      <Select label={t("kind")} name="kind" defaultValue={row?.kind ?? "percent"} options={(["percent", "fixed", "free_shipping"] as const).map((value) => ({ value, label: t(`kinds.${value}`) }))} />
      <Input label={t("value")} name="value" type="number" min={0} step="0.01" hint={t("valueHint")} defaultValue={row ? String(row.value) : ""} />
      <Input label={t("maxDiscount")} name="max_discount" type="number" min="0.01" step="0.01" hint={t("maxDiscountHint")} defaultValue={row?.max_discount != null ? String(row.max_discount) : ""} />
      <Input label={t("minOrder")} name="min_order" type="number" min={0} step="0.01" defaultValue={row ? String(row.min_order) : "0"} />
      <Input label={t("usageLimit")} name="usage_limit" type="number" min={1} step={1} hint={t("blankUnlimited")} defaultValue={row?.usage_limit != null ? String(row.usage_limit) : ""} />
      <Input label={t("perCustomer")} name="per_customer_limit" type="number" min={1} step={1} hint={t("blankUnlimited")} defaultValue={row?.per_customer_limit != null ? String(row.per_customer_limit) : "1"} />
      <Input label={t("startsAt")} name="starts_at" type="datetime-local" defaultValue={local(row?.starts_at ?? null)} />
      <Input label={t("endsAt")} name="ends_at" type="datetime-local" defaultValue={local(row?.ends_at ?? null)} />
      <Area label={t("description")} name="description" rows={2} maxLength={200} hint={t("descriptionHint")} defaultValue={row?.description ?? ""} />
      <fieldset className="col-span-full">
        <legend className="mb-1.5 font-medium">{t("categories")}</legend>
        <p className="mb-2 text-sm text-muted">{t("scopeHint")}</p>
        <div className="flex flex-wrap gap-x-5">
          {need(categories).map((category) => (
            <label key={category.id} className="flex min-h-11 items-center gap-2">
              <input type="checkbox" name="category_ids" value={category.id} defaultChecked={row?.category_ids.includes(category.id)} className="size-5 accent-violet" /> {category.name_en}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="col-span-full grid gap-1.5">
        <span className="font-medium">{t("products")}</span>
        <select name="product_ids" multiple defaultValue={row?.product_ids ?? []} className="field min-h-32">
          {need(products).map((product) => <option key={product.id} value={product.id}>{product.name_en}</option>)}
        </select>
        <span className="text-sm text-muted">{t("productsHint")}</span>
      </label>
      <Checkbox label={t("active")} name="is_active" defaultChecked={row?.is_active ?? true} />
    </>
  );

  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel>
          {rows.length === 0 ? <Empty>{t("none")}</Empty> : (
            <ul className="grid gap-3">
              {rows.map((row) => (
                <li key={row.id} className="rounded-xl border border-line">
                  <details>
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 p-4">
                      <span><span className="font-mono font-semibold">{row.code}</span> <span className="text-muted">· {describe(row)}</span>
                        <span className="block text-sm text-muted">{t("used", { count: row.used_count })}{row.usage_limit ? ` / ${row.usage_limit}` : ""}{row.ends_at ? ` · ${t("until", { date: show.time(row.ends_at) })}` : ""}</span></span>
                      <Pill status={state(row)}>{t(`states.${state(row)}`)}</Pill>
                    </summary>
                    <div className="border-t border-line p-4">
                      <Form action={saveCoupon} submit={common("save")}>{fields(row)}</Form>
                      <div className="mt-4 border-t border-line pt-4">
                        <ActionButton action={deleteCoupon} fields={{ id: row.id }} label={row.used_count ? t("disable") : t("delete")} confirm={t("deleteConfirm")} tone="danger" />
                      </div>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={t("add")}><Form action={saveCoupon} submit={t("add")}>{fields()}</Form></Panel>
      </div>
    </>
  );
}
