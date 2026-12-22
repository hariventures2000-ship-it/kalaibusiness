import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Empty, Pages, PageTitle, Panel, Table } from "@/components/ui";
import { businessNames, getBusiness, requireOwner, type BusinessSlug } from "@/lib/access";
import { need, oneOf, PAGE_SIZE, pageOf } from "@/lib/data";
import { describeLog } from "@/lib/log";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

const entities = [
  "bookings", "booking_assignments", "payments", "payment_orders", "refunds", "vehicles", "vehicle_pricing", "vehicle_availability", "drivers",
  "driver_profiles", "driver_documents", "business_services", "projects", "customer_enquiries", "testimonials", "company_settings", "social_links", "profiles", "user_roles", "security",
] as const;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

interface Entry {
  id: number; actor_id: string | null; action: string; entity: string; entity_id: string | null; changed: string[]; created_at: string; reason: string | null;
  business_slug: string | null; old_values: Record<string, unknown> | null; new_values: Record<string, unknown> | null; request_id: string | null;
}

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("activity") };
}

/** The audit trail. The database refuses to change or delete an entry, so this page only reads. */
export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
  await requireOwner();
  const params = await searchParams;
  const page = pageOf(params.page);
  const entity = oneOf(params.entity, entities);
  const day = (value: unknown) => (typeof value === "string" && DAY.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined);
  const from = day(params.from), to = day(params.to);
  const business = await getBusiness();
  const t = await getTranslations("log");
  const nav = await getTranslations("nav");
  const show = await getShow();
  const text = await describeLog();
  const supabase = await createClient();
  let query = supabase.from("activity_logs")
    .select("id, actor_id, action, entity, entity_id, changed, created_at, reason, business_slug, old_values, new_values, request_id", { count: "exact" })
    .order("id", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (entity) query = query.eq("entity", entity);
  if (business) query = query.eq("business_slug", business);
  if (from) query = query.gte("created_at", `${from}T00:00:00+05:30`);
  if (to) query = query.lt("created_at", new Date(Date.parse(`${to}T00:00:00+05:30`) + 86_400_000).toISOString());
  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  const rows = data as Entry[];
  const ids = [...new Set(rows.map((row) => row.actor_id).filter(Boolean))];
  const people = ids.length ? need(await supabase.from("profiles").select("id, full_name, email").in("id", ids)) : [];
  const actor = (id: string | null) => {
    const person = people.find((item) => item.id === id);
    return person ? person.full_name || person.email : t("system");
  };
  const value = (item: unknown) => (item === null || item === undefined || item === "" ? "–" : typeof item === "object" ? JSON.stringify(item) : String(item));

  return (
    <>
      <PageTitle title={nav("activity")} text={business ? `${businessNames[business]}. ${t("intro")}` : t("intro")} />
      <form action="/activity" className="mb-5 grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_1fr_1fr_auto] sm:items-end">
        <label className="grid gap-1 text-sm">{t("record")}
          <select name="entity" defaultValue={entity ?? ""} className="field">
            <option value="">{t("everything")}</option>
            {entities.map((item) => <option key={item} value={item}>{t(`entities.${item}`)}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">{t("from")}<input type="date" name="from" defaultValue={from} className="field" /></label>
        <label className="grid gap-1 text-sm">{t("to")}<input type="date" name="to" defaultValue={to} className="field" /></label>
        <div className="flex gap-2"><button type="submit" className="button">{t("apply")}</button><Link href="/activity" className="button button-quiet">{t("clear")}</Link></div>
      </form>
      <Panel>
        {rows.length === 0 ? <Empty>{t("empty")}</Empty> : (
          <Table head={[t("when"), t("who"), t("what"), t("fields")]}>
            {rows.map((row) => {
              const keys = [...new Set([...Object.keys(row.old_values ?? {}), ...Object.keys(row.new_values ?? {})])];
              return (
                <tr key={row.id}>
                  <td className="whitespace-nowrap">{show.time(row.created_at)}</td>
                  <td>{row.entity === "security" && !row.actor_id ? "–" : actor(row.actor_id)}</td>
                  <td>
                    {text(row)}
                    {row.business_slug && <span className="block text-sm text-muted">{businessNames[row.business_slug as BusinessSlug]}</span>}
                    {row.entity_id && row.entity !== "security" && <span className="block font-mono text-xs break-all text-muted">{row.entity_id}</span>}
                  </td>
                  <td className="text-sm">
                    {row.reason && <p>{row.reason}</p>}
                    {row.changed.length > 0 && <p className="text-muted">{row.changed.join(", ")}</p>}
                    {(keys.length > 0 || row.request_id) && (
                      <details className="mt-1">
                        <summary className="link">{t("values")}</summary>
                        <ul className="mt-1 grid gap-0.5 break-all text-muted">
                          {keys.map((key) => (
                            <li key={key}>{key}: {row.action === "update" ? `${value(row.old_values?.[key])} → ${value(row.new_values?.[key])}` : value((row.new_values ?? row.old_values)?.[key])}</li>
                          ))}
                          {row.request_id && <li className="font-mono text-xs">{t("request")}: {row.request_id}</li>}
                        </ul>
                      </details>
                    )}
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
        <Pages path="/activity" page={page} total={count ?? 0} size={PAGE_SIZE} keep={{ entity, from, to }} />
      </Panel>
    </>
  );
}
