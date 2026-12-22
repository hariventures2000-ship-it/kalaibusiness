import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { saveCategory } from "@/actions/vehicles";
import { Checkbox, Form, Input, Select } from "@/components/Form";
import { Empty, Filters, PageTitle, Panel, Pill, Table } from "@/components/ui";
import { travelsOnly } from "@/components/TravelsOnly";
import { requireOwner } from "@/lib/access";
import { need, oneOf } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

const statuses = ["active", "inactive", "maintenance", "unavailable", "archived"] as const;
const groups = ["car", "tempo_traveller", "minivan", "bus"] as const;

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("vehicles") };
}

export default async function VehiclesPage({ searchParams }: PageProps<"/vehicles">) {
  await requireOwner();
  const status = oneOf((await searchParams).status, statuses);
  const t = await getTranslations("vehicle");
  const nav = await getTranslations("nav");
  const other = await travelsOnly(nav("vehicles"));
  if (other) return other;
  const common = await getTranslations("common");
  const show = await getShow();
  const supabase = await createClient();

  let query = supabase.from("vehicles").select("id, name, registration_number, seats, status, online_booking, vehicle_categories(name_en), vehicle_pricing(model, rate, is_active)").order("name");
  query = status === "archived" ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (status && status !== "archived") query = query.eq("status", status);
  const [vehicles, categories] = await Promise.all([
    query.then(need),
    supabase.from("vehicle_categories").select("*").order("vehicle_group").order("sort_order").then(need),
  ]);
  type Row = { id: string; name: string; registration_number: string | null; seats: number; status: string; online_booking: boolean; vehicle_categories: { name_en: string }; vehicle_pricing: { model: string; rate: number; is_active: boolean } | null };

  const categoryFields = (item?: (typeof categories)[number]) => (
    <>
      {item && <input type="hidden" name="id" value={item.id} />}
      <Select label={t("group")} name="vehicle_group" defaultValue={item?.vehicle_group ?? "car"} options={groups.map((value) => ({ value, label: t(`groups.${value}`) }))} />
      <Input label={common("order")} name="sort_order" inputMode="numeric" defaultValue={item?.sort_order ?? 0} />
      <Input label={common("nameEn")} name="name_en" maxLength={80} defaultValue={item?.name_en} />
      <Input label={common("nameTa")} name="name_ta" lang="ta" maxLength={120} defaultValue={item?.name_ta ?? ""} />
      <Checkbox label={common("visible")} name="is_active" defaultChecked={item?.is_active ?? true} />
    </>
  );

  return (
    <>
      <PageTitle title={nav("vehicles")} action={<Link href="/vehicles/new" className="button">{t("add")}</Link>} />
      <Filters path="/vehicles" param="status" current={status} options={statuses.map((value) => ({ value, label: t(`status.${value}`) }))} />
      <Panel className="mt-5">
        {vehicles.length === 0 ? <Empty>{status ? t("noMatch") : t("emptyFleet")}</Empty> : (
          <Table head={[t("name"), t("category"), t("registration"), t("seats"), t("price"), t("onlineShort"), common("status")]}>
            {(vehicles as unknown as Row[]).map((row) => (
              <tr key={row.id}>
                <td><Link href={`/vehicles/${row.id}`} className="link">{row.name}</Link></td>
                <td>{row.vehicle_categories.name_en}</td>
                <td className="whitespace-nowrap">{row.registration_number ?? "–"}</td>
                <td>{row.seats}</td>
                <td className="whitespace-nowrap">{row.vehicle_pricing?.is_active ? `${show.money(row.vehicle_pricing.rate)} ${t(`units.${row.vehicle_pricing.model}`)}` : t("noPrice")}</td>
                <td>{t(row.online_booking ? "onlineYes" : "onlineNo")}</td>
                <td><Pill status={row.status}>{t(`status.${row.status}`)}</Pill></td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <Panel title={t("categories")} className="mt-6">
        <ul className="divide-y divide-line">
          {categories.map((item) => (
            <li key={item.id}>
              <details className="group py-1">
                <summary className="flex min-h-11 flex-wrap items-center justify-between gap-3 py-1.5">
                  <span>{item.name_en} <span className="text-muted">· {t(`groups.${item.vehicle_group}`)}</span></span>
                  <span className="flex items-center gap-3">{!item.is_active && <Pill status="inactive">{common("hidden")}</Pill>}<span className="link">{common("edit")}</span></span>
                </summary>
                <div className="py-4"><Form action={saveCategory} submit={common("save")}>{categoryFields(item)}</Form></div>
              </details>
            </li>
          ))}
        </ul>
        <details className="mt-4 rounded-xl border border-dashed border-line p-4">
          <summary className="link">{t("addCategory")}</summary>
          <div className="mt-4"><Form action={saveCategory} submit={common("add")}>{categoryFields()}</Form></div>
        </details>
      </Panel>
    </>
  );
}
