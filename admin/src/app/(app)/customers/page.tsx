import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Empty, Pages, PageTitle, Panel, Pill, Search, Table } from "@/components/ui";
import { requireAccess } from "@/lib/access";
import { cleanSearch, need, PAGE_SIZE, pageOf } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("customers") };
}

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  await requireAccess("staff");
  const params = await searchParams;
  const q = cleanSearch(params.q);
  const page = pageOf(params.page);
  const t = await getTranslations("customer");
  const nav = await getTranslations("nav");
  const common = await getTranslations("common");
  const show = await getShow();
  const supabase = await createClient();

  const team = need(await supabase.from("user_roles").select("user_id").neq("role", "CUSTOMER")).map((row) => row.user_id);
  let query = supabase
    .from("profiles").select("id, full_name, email, phone, status, created_at", { count: "exact" })
    .order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (team.length) query = query.not("id", "in", `(${team.join(",")})`);
  if (q) query = query.or(`full_name.ilike."%${q}%",email.ilike."%${q}%",phone.ilike."%${q}%"`);
  const { data, count, error } = await query;
  if (error) throw new Error(error.message);

  return (
    <>
      <PageTitle title={nav("customers")} action={<Search path="/customers" value={q} />} />
      <Panel>
        {data.length === 0 ? <Empty>{t("empty")}</Empty> : (
          <Table head={[t("name"), t("email"), t("phone"), t("joined"), common("status")]}>
            {data.map((row) => (
              <tr key={row.id}>
                <td><Link href={`/customers/${row.id}`} className="link">{row.full_name || t("noName")}</Link></td>
                <td>{row.email}</td>
                <td className="whitespace-nowrap">{row.phone ?? "–"}</td>
                <td className="whitespace-nowrap">{show.date(row.created_at)}</td>
                <td><Pill status={row.status}>{t(`status.${row.status}`)}</Pill></td>
              </tr>
            ))}
          </Table>
        )}
        <Pages path="/customers" page={page} total={count ?? 0} size={PAGE_SIZE} keep={{ q }} />
      </Panel>
    </>
  );
}
