import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Empty, Filters, PageTitle, Panel, Pill, Search, Table } from "@/components/ui";
import { travelsOnly } from "@/components/TravelsOnly";
import { requireOwner } from "@/lib/access";
import { cleanSearch, need, oneOf } from "@/lib/data";
import { driverStatuses } from "@/lib/driver-options";
import { getShow, indiaDate } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

type Row = {
  id: string; full_name: string; phone: string; employee_code: string | null; user_id: string | null; status: string;
  vehicles: { name: string } | null; driver_profiles: { licence_expiry: string | null } | null;
};

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("drivers") };
}

export default async function DriversPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireOwner();
  const query = await searchParams;
  const status = oneOf(query.status, driverStatuses);
  const q = cleanSearch(query.q);
  const t = await getTranslations("driver");
  const nav = await getTranslations("nav");
  const other = await travelsOnly(nav("drivers"));
  if (other) return other;
  const show = await getShow();
  const supabase = await createClient();

  let list = supabase.from("drivers")
    .select("id, full_name, phone, employee_code, user_id, status, vehicles(name), driver_profiles(licence_expiry)").order("full_name");
  if (status) list = list.eq("status", status);
  if (q) list = list.or(`full_name.ilike.%${q}%,phone.ilike.%${q}%,employee_code.ilike.%${q}%,email.ilike.%${q}%`);
  const drivers = need(await list) as unknown as Row[];
  const today = indiaDate(new Date());
  const soon = indiaDate(new Date(new Date().getTime() + 30 * 86_400_000));
  const keep = { status, q: q || undefined };

  return (
    <>
      <PageTitle title={nav("drivers")} text={t("listText")} action={<Link href="/drivers/new" className="button">{t("add")}</Link>} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <Filters path="/drivers" param="status" current={status} keep={keep} options={driverStatuses.map((value) => ({ value, label: t(`status.${value}`) }))} />
        <Search path="/drivers" value={q} keep={{ status }} />
      </div>
      <Panel>
        {drivers.length === 0 ? <Empty>{status || q ? t("noMatch") : t("emptyManager")}</Empty> : (
          <Table head={[t("name"), t("employeeCode"), t("phone"), t("vehicle"), t("signIn"), t("expiry"), t("statusLabel")]}>
            {drivers.map((row) => {
              const expiry = row.driver_profiles?.licence_expiry;
              return (
                <tr key={row.id}>
                  <td><Link href={`/drivers/${row.id}`} className="link">{row.full_name}</Link></td>
                  <td className="whitespace-nowrap">{row.employee_code ?? "–"}</td>
                  <td className="whitespace-nowrap">{row.phone}</td>
                  <td>{row.vehicles?.name ?? "–"}</td>
                  <td>{t(row.user_id ? "hasAccount" : "noAccount")}</td>
                  <td className="whitespace-nowrap">
                    {expiry ? <>{show.date(expiry)} {expiry < today ? <Pill status="expired">{t("expired")}</Pill> : expiry <= soon && <Pill status="pending">{t("expiresSoon")}</Pill>}</> : "–"}
                  </td>
                  <td><Pill status={row.status}>{t(`status.${row.status}`)}</Pill></td>
                </tr>
              );
            })}
          </Table>
        )}
      </Panel>
    </>
  );
}
