import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { moderateReview } from "@/actions/eco";
import { ActionButton } from "@/components/Form";
import { Empty, PageTitle, Pages, Panel, Pill, Tabs } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { need, oneOf, PAGE_SIZE, pageOf } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("eco.tabs"))("reviews") };
}

interface Review {
  id: string; reviewer_name: string; rating: number; title: string | null; body: string; status: string; is_verified: boolean;
  report_count: number; created_at: string; product: { id: string; name_en: string } | null;
}

/** Customers' product reviews. Only approved ones appear in the store. */
export default async function EcoReviews({ searchParams }: PageProps<"/eco/reviews">) {
  await requireOwner();
  const params = await searchParams;
  const status = oneOf(params.status, ["pending", "approved", "rejected", "hidden", "reported"] as const) ?? "pending";
  const page = pageOf(params.page);
  const [t, show, supabase] = await Promise.all([getTranslations("eco.reviews"), getShow(), createClient()]);
  let query = supabase.from("eco_reviews")
    .select("id, reviewer_name, rating, title, body, status, is_verified, report_count, created_at, product:eco_products(id, name_en)", { count: "exact" })
    .order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  query = status === "reported" ? query.gt("report_count", 0).neq("status", "rejected") : query.eq("status", status);
  const result = await query;
  const rows = need(result) as unknown as Review[];
  const actions: Record<string, ("approved" | "rejected" | "hidden" | "pending")[]> = {
    pending: ["approved", "rejected"], approved: ["hidden"], hidden: ["approved"], rejected: ["approved"],
  };

  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      <Tabs label={t("filter")} items={(["pending", "approved", "hidden", "rejected", "reported"] as const).map((value) => ({
        href: value === "pending" ? "/eco/reviews" : `/eco/reviews?status=${value}`, label: t(`statuses.${value}`), current: value === status,
      }))} />
      <Panel>
        {rows.length === 0 ? <Empty>{t("none")}</Empty> : (
          <ul className="divide-y divide-line">
            {rows.map((row) => (
              <li key={row.id} className="grid gap-3 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p><span aria-label={t("stars", { count: row.rating })} className="text-[#ffcf99]">{"★".repeat(row.rating)}<span className="text-white/20">{"★".repeat(5 - row.rating)}</span></span>
                      {row.title && <span className="ml-2 font-semibold">{row.title}</span>}</p>
                    <p className="text-sm text-muted">{row.reviewer_name}{row.is_verified ? ` · ${t("verified")}` : ""} · {show.date(row.created_at)}
                      {row.product && <> · <Link href={`/eco/products/${row.product.id}`} className="link">{row.product.name_en}</Link></>}</p>
                  </div>
                  <span className="flex flex-wrap gap-2">
                    {row.report_count > 0 && <Pill status="failed">{t("reports", { count: row.report_count })}</Pill>}
                    <Pill status={row.status === "hidden" ? "inactive" : row.status}>{t(`statuses.${row.status}`)}</Pill>
                  </span>
                </div>
                <p className="whitespace-pre-line">{row.body}</p>
                <div className="flex flex-wrap gap-3">
                  {(actions[row.status] ?? []).map((next) => (
                    <ActionButton key={next} action={moderateReview} fields={{ id: row.id, status: next }} label={t(`do.${next}`)} tone={next === "approved" ? "main" : "quiet"} />
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pages path="/eco/reviews" page={page} total={result.count ?? 0} size={PAGE_SIZE} keep={{ status: status === "pending" ? undefined : status }} />
      </Panel>
    </>
  );
}
