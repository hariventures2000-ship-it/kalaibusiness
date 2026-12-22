import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Empty, Filters, Pages, PageTitle, Panel, Pill, Search, Table, Tabs } from "@/components/ui";
import { businessNames, businessSlugs, getBusiness, requireOwner, type BusinessSlug } from "@/lib/access";
import { cleanSearch, oneOf, PAGE_SIZE, pageOf } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

const statuses = ["new", "in_progress", "responded", "closed"] as const;

const quotes = ["sent", "accepted", "declined"] as const;

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("enquiries") };
}

export default async function EnquiriesPage({ searchParams }: PageProps<"/enquiries">) {
  await requireOwner();
  const params = await searchParams;
  const status = oneOf(params.status, statuses);
  // The business chosen in the header wins; otherwise the list has its own filter.
  const chosen = await getBusiness();
  const business = chosen ?? oneOf(params.business, [...businessSlugs, "general"] as const);
  const quote = oneOf(params.quote, quotes);
  const q = cleanSearch(params.q);
  const page = pageOf(params.page);
  const t = await getTranslations("enquiry");
  const nav = await getTranslations("nav");
  const show = await getShow();
  const supabase = await createClient();

  let query = supabase
    .from("customer_enquiries").select("id, name, subject, business_slug, kind, status, quote_status, quote_amount, created_at", { count: "exact" })
    .order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  if (quote) query = query.eq("quote_status", quote);
  if (business) query = business === "general" ? query.is("business_slug", null) : query.eq("business_slug", business);
  if (q) query = query.or(`name.ilike."%${q}%",subject.ilike."%${q}%",email.ilike."%${q}%"`);
  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  const businessLabel = (slug: string | null) => (slug ? businessNames[slug as BusinessSlug] : t("general"));

  return (
    <>
      <PageTitle title={nav("enquiries")} action={<Search path="/enquiries" value={q} keep={{ status, business, quote }} />} />
      <Tabs label={nav("customers")} items={[{ href: "/customers", label: nav("customers") }, { href: "/enquiries", label: nav("enquiries"), current: true }]} />
      <div className="grid gap-3">
        <Filters path="/enquiries" param="status" current={status} keep={{ q, business, quote }} options={statuses.map((value) => ({ value, label: t(`status.${value}`) }))} />
        {!chosen && <Filters path="/enquiries" param="business" current={business} keep={{ q, status, quote }} options={[...businessSlugs.map((value) => ({ value: value as string, label: businessLabel(value) })), { value: "general", label: t("general") }]} />}
        <Filters path="/enquiries" param="quote" current={quote} keep={{ q, status, business }} options={quotes.map((value) => ({ value, label: t(`quoteFilter.${value}`) }))} />
      </div>
      <Panel className="mt-5">
        {data.length === 0 ? <Empty>{t("empty")}</Empty> : (
          <Table head={[t("subject"), t("from"), t("business"), t("received"), t("quote"), t("statusLabel")]}>
            {data.map((row) => (
              <tr key={row.id}>
                <td><Link href={`/enquiries/${row.id}`} className="link break-words">{row.subject}</Link>{row.kind === "quotation" && <span className="block text-sm text-muted">{t("quotation")}</span>}</td>
                <td>{row.name}</td>
                <td>{businessLabel(row.business_slug)}</td>
                <td className="whitespace-nowrap">{show.time(row.created_at)}</td>
                <td>{row.quote_status ? <><span className="block whitespace-nowrap">{show.money(row.quote_amount)}</span><Pill status={row.quote_status}>{t(`quoteStatus.${row.quote_status}`)}</Pill></> : "–"}</td>
                <td><Pill status={row.status}>{t(`status.${row.status}`)}</Pill></td>
              </tr>
            ))}
          </Table>
        )}
        <Pages path="/enquiries" page={page} total={count ?? 0} size={PAGE_SIZE} keep={{ status, business, q, quote }} />
      </Panel>
    </>
  );
}
