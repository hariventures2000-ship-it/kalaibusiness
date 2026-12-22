import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Empty, Filters, Pages, PageTitle, Panel, Pill, Search, Table, Tabs } from "@/components/ui";
import { businessNames, getBusiness, requireOwner } from "@/lib/access";
import { cleanSearch, oneOf, PAGE_SIZE, pageOf } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

interface Row { id: string; full_name: string; email: string; phone: string | null; status: string; created_at: string; bookings: number; enquiries: number; paid: number; total: number }

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("customers") };
}

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  await requireOwner();
  const params = await searchParams;
  const business = await getBusiness();
  const status = oneOf(params.status, ["active", "disabled"] as const);
  const q = cleanSearch(params.q);
  const page = pageOf(params.page);
  const t = await getTranslations("customer");
  const nav = await getTranslations("nav");
  const common = await getTranslations("common");
  const show = await getShow();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("owner_customers", {
    p_business: business ?? null, p_search: q || null, p_status: status ?? null, p_limit: PAGE_SIZE, p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) throw new Error(error.message);
  const rows = data as Row[];

  return (
    <>
      <PageTitle title={nav("customers")} text={business ? t("only", { business: businessNames[business] }) : undefined} action={<Search path="/customers" value={q} keep={{ status }} />} />
      <Tabs label={nav("customers")} items={[{ href: "/customers", label: nav("customers"), current: true }, { href: "/enquiries", label: nav("enquiries") }]} />
      <div className="mb-5"><Filters path="/customers" param="status" current={status} keep={{ q }} options={["active", "disabled"].map((value) => ({ value, label: t(`status.${value}`) }))} /></div>
      <Panel>
        {rows.length === 0 ? <Empty>{t("empty")}</Empty> : (
          <Table head={[t("name"), t("email"), t("phone"), t("bookings"), t("enquiries"), t("paid"), t("joined"), common("status")]}>
            {rows.map((row) => (
              <tr key={row.id}>
                <td><Link href={`/customers/${row.id}`} className="link">{row.full_name || t("noName")}</Link></td>
                <td>{row.email}</td>
                <td className="whitespace-nowrap">{row.phone ?? "–"}</td>
                <td>{show.count(row.bookings)}</td>
                <td>{show.count(row.enquiries)}</td>
                <td className="whitespace-nowrap">{show.money(row.paid)}</td>
                <td className="whitespace-nowrap">{show.date(row.created_at)}</td>
                <td><Pill status={row.status}>{t(`status.${row.status}`)}</Pill></td>
              </tr>
            ))}
          </Table>
        )}
        <Pages path="/customers" page={page} total={Number(rows[0]?.total ?? 0)} size={PAGE_SIZE} keep={{ q, status }} />
      </Panel>
    </>
  );
}
