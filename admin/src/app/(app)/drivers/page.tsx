import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Empty, PageTitle, Panel, Pill, Table } from "@/components/ui";
import { requireAccess } from "@/lib/access";
import { need } from "@/lib/data";
import { getShow, indiaDate } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

type Row = {
  id: string; full_name: string; phone: string; user_id: string | null; is_active: boolean;
  vehicles: { name: string } | null; driver_profiles: { licence_expiry: string | null } | null;
};

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("drivers") };
}

export default async function DriversPage() {
  const account = await requireAccess("kalai-travels");
  const t = await getTranslations("driver");
  const nav = await getTranslations("nav");
  const common = await getTranslations("common");
  const show = await getShow();
  const supabase = await createClient();
  const manages = account.can("drivers");
  // Licence details come back empty for staff who do not manage drivers.
  const drivers = need(await supabase.from("drivers").select("id, full_name, phone, user_id, is_active, vehicles(name), driver_profiles(licence_expiry)").order("full_name")) as unknown as Row[];
  const today = indiaDate(new Date());
  const soon = indiaDate(new Date(new Date().getTime() + 30 * 86_400_000));

  return (
    <>
      <PageTitle title={nav("drivers")} action={manages && <Link href="/drivers/new" className="button">{t("add")}</Link>} />
      <Panel>
        {drivers.length === 0 ? <Empty>{t("empty")}</Empty> : (
          <Table head={[t("name"), t("phone"), t("vehicle"), t("signIn"), ...(manages ? [t("expiry")] : []), common("status")]}>
            {drivers.map((row) => {
              const expiry = row.driver_profiles?.licence_expiry;
              return (
                <tr key={row.id}>
                  <td><Link href={`/drivers/${row.id}`} className="link">{row.full_name}</Link></td>
                  <td className="whitespace-nowrap">{row.phone}</td>
                  <td>{row.vehicles?.name ?? "–"}</td>
                  <td>{t(row.user_id ? "hasAccount" : "noAccount")}</td>
                  {manages && (
                    <td className="whitespace-nowrap">
                      {expiry ? <>{show.date(expiry)} {expiry < today ? <Pill status="expired">{t("expired")}</Pill> : expiry <= soon && <Pill status="pending">{t("expiresSoon")}</Pill>}</> : "–"}
                    </td>
                  )}
                  <td><Pill status={row.is_active ? "active" : "inactive"}>{common(row.is_active ? "active" : "inactive")}</Pill></td>
                </tr>
              );
            })}
          </Table>
        )}
      </Panel>
    </>
  );
}
