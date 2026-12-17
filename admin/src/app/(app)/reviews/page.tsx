import { getTranslations } from "next-intl/server";
import { deleteReview, saveReview } from "@/actions/content";
import { ActionButton, Area, Checkbox, Form, Input, Select } from "@/components/Form";
import { Empty, PageTitle, Panel, Pill } from "@/components/ui";
import { businessNames, requireAccess, type BusinessSlug } from "@/lib/access";
import { need } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

type Review = { id: string; business_slug: BusinessSlug; customer_name: string; review: string; rating: number; is_published: boolean };

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("reviews") };
}

export default async function ReviewsPage() {
  const account = await requireAccess("staff");
  const t = await getTranslations("review");
  const nav = await getTranslations("nav");
  const common = await getTranslations("common");
  const supabase = await createClient();
  const reviews = (account.businesses.length
    ? need(await supabase.from("testimonials").select("id, business_slug, customer_name, review, rating, is_published").in("business_slug", account.businesses).order("created_at", { ascending: false }))
    : []) as Review[];

  const fields = (item?: Review) => (
    <>
      {item && <input type="hidden" name="id" value={item.id} />}
      <Input label={t("name")} name="customer_name" maxLength={80} defaultValue={item?.customer_name} />
      <Select label={t("business")} name="business_slug" defaultValue={item?.business_slug} empty={common("choose")} options={account.businesses.map((value) => ({ value, label: businessNames[value] }))} />
      <Area label={t("text")} name="review" maxLength={1000} defaultValue={item?.review} />
      <Select label={t("rating")} name="rating" defaultValue={item ? String(item.rating) : ""} empty={common("choose")} options={[5, 4, 3, 2, 1].map((value) => ({ value: String(value), label: String(value) }))} />
      <Checkbox label={t("published")} name="is_published" hint={t("publishedHint")} defaultChecked={item?.is_published} />
    </>
  );

  return (
    <>
      <PageTitle title={nav("reviews")} text={t("intro")} />
      <Panel>
        {reviews.length === 0 ? <Empty>{t("empty")}</Empty> : (
          <ul className="divide-y divide-line">
            {reviews.map((item) => (
              <li key={item.id}>
                <details className="py-1">
                  <summary className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <span className="min-w-0 flex-1"><span className="font-semibold">{item.customer_name}</span> <span className="text-muted">· {businessNames[item.business_slug]} · {item.rating}/5</span><span className="mt-1 line-clamp-2 block text-muted">{item.review}</span></span>
                    <span className="flex items-center gap-3"><Pill status={item.is_published ? "published" : "draft"}>{t(item.is_published ? "live" : "draft")}</Pill><span className="link">{common("edit")}</span></span>
                  </summary>
                  <div className="grid gap-5 py-4">
                    <Form action={saveReview} submit={common("save")}>{fields(item)}</Form>
                    <ActionButton action={deleteReview} fields={{ id: item.id }} label={common("delete")} confirm={common("sure")} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
        {account.businesses.length > 0 && (
          <details className="mt-5 rounded-xl border border-dashed border-line p-4">
            <summary className="link">{t("add")}</summary>
            <div className="mt-4"><Form action={saveReview} submit={common("add")}>{fields()}</Form></div>
          </details>
        )}
      </Panel>
    </>
  );
}
