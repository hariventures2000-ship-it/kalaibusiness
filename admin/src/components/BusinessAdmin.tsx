import { getTranslations } from "next-intl/server";
import Image from "next/image";
import Link from "next/link";
import { deleteOffering, saveOffering, uploadOfferingImage } from "@/actions/content";
import { businessNames, requireAccess, type BusinessSlug } from "@/lib/access";
import { need } from "@/lib/data";
import { mediaUrl } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { ActionButton, Area, Checkbox, Form, Input, Select, UploadButton } from "./Form";
import { Empty, PageTitle, Panel, Pill } from "./ui";

interface Offering {
  id: string; kind: string; name_en: string; name_ta: string | null; description_en: string | null; description_ta: string | null;
  price_note: string | null; image_path: string | null; sort_order: number; is_active: boolean;
}

/** One business: its published products and services, with shortcuts to its enquiries. */
export async function BusinessAdmin({ slug }: { slug: BusinessSlug }) {
  await requireAccess(slug);
  const t = await getTranslations("offering");
  const common = await getTranslations("common");
  const nav = await getTranslations("nav");
  const supabase = await createClient();
  const [offerings, open] = await Promise.all([
    supabase.from("business_services").select("*").eq("business_slug", slug).order("sort_order").order("name_en").then(need) as Promise<Offering[]>,
    supabase.from("customer_enquiries").select("id", { count: "exact", head: true }).eq("business_slug", slug).in("status", ["new", "in_progress"]),
  ]);

  const fields = (item?: Offering) => (
    <>
      {item && <input type="hidden" name="id" value={item.id} />}
      <input type="hidden" name="business_slug" value={slug} />
      <Input label={common("nameEn")} name="name_en" maxLength={120} defaultValue={item?.name_en} />
      <Input label={common("nameTa")} name="name_ta" lang="ta" maxLength={160} defaultValue={item?.name_ta ?? ""} />
      <Select label={t("kind")} name="kind" defaultValue={item?.kind ?? (slug === "kalai-eco-plates" ? "product" : "service")} options={["service", "product"].map((value) => ({ value, label: t(`kinds.${value}`) }))} />
      <Input label={t("price")} name="price_note" maxLength={120} hint={t("priceHint")} defaultValue={item?.price_note ?? ""} />
      <Area label={common("descriptionEn")} name="description_en" maxLength={1000} defaultValue={item?.description_en ?? ""} />
      <Area label={common("descriptionTa")} name="description_ta" lang="ta" maxLength={1500} defaultValue={item?.description_ta ?? ""} />
      <Input label={common("order")} name="sort_order" inputMode="numeric" defaultValue={item?.sort_order ?? 0} />
      <Checkbox label={common("visible")} name="is_active" defaultChecked={item?.is_active ?? true} />
    </>
  );

  return (
    <>
      <PageTitle
        title={businessNames[slug]}
        action={
          <>
            {slug === "kalai-travels" && <Link href="/bookings" className="button button-quiet">{nav("bookings")}</Link>}
            <Link href={`/enquiries?business=${slug}`} className="button button-quiet">{t("openEnquiries", { count: open.count ?? 0 })}</Link>
          </>
        }
      />
      <Panel title={t("title")}>
        <p className="mb-5 text-muted">{t("text")}</p>
        {offerings.length === 0 ? <Empty>{t("empty")}</Empty> : (
          <ul className="divide-y divide-line">
            {offerings.map((item) => (
              <li key={item.id}>
                <details className="py-1">
                  <summary className="flex min-h-12 flex-wrap items-center justify-between gap-3 py-2">
                    <span>{item.name_en}<span className="text-muted"> · {t(`kinds.${item.kind}`)}</span></span>
                    <span className="flex items-center gap-3">{!item.is_active && <Pill status="inactive">{common("hidden")}</Pill>}<span className="link">{common("edit")}</span></span>
                  </summary>
                  <div className="grid gap-5 py-4">
                    <div className="flex flex-wrap items-center gap-4">
                      {item.image_path && (
                        <div className="relative h-24 w-40 overflow-hidden rounded-xl">
                          <Image src={mediaUrl(item.image_path)} alt={item.name_en} fill sizes="10rem" className="object-cover" />
                        </div>
                      )}
                      <UploadButton action={uploadOfferingImage} fields={{ id: item.id, business: slug }} label={t("photo")} accept="image/jpeg,image/png,image/webp" />
                    </div>
                    <Form action={saveOffering} submit={common("save")}>{fields(item)}</Form>
                    <ActionButton action={deleteOffering} fields={{ id: item.id, business: slug }} label={common("delete")} confirm={common("sure")} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
        <details className="mt-5 rounded-xl border border-dashed border-line p-4">
          <summary className="link">{t("add")}</summary>
          <div className="mt-4"><Form action={saveOffering} submit={common("add")}>{fields()}</Form></div>
        </details>
      </Panel>
    </>
  );
}
