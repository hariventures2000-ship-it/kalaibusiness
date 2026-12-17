import { getTranslations } from "next-intl/server";
import { Empty, Pages, PageTitle, Panel, Table } from "@/components/ui";
import { requireAccess } from "@/lib/access";
import { need, PAGE_SIZE, pageOf } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("activity") };
}

export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
  await requireAccess("super");
  const page = pageOf((await searchParams).page);
  const t = await getTranslations("log");
  const nav = await getTranslations("nav");
  const show = await getShow();
  const supabase = await createClient();
  const { data, count, error } = await supabase
    .from("activity_logs").select("id, actor_id, action, entity, entity_id, changed, created_at", { count: "exact" })
    .order("id", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error) throw new Error(error.message);
  const ids = [...new Set(data.map((row) => row.actor_id).filter(Boolean))];
  const people = ids.length ? need(await supabase.from("profiles").select("id, full_name, email").in("id", ids)) : [];
  const actor = (id: string | null) => {
    const person = people.find((item) => item.id === id);
    return person ? person.full_name || person.email : t("system");
  };
  const label = (group: "actions" | "entities", key: string) => (t.has(`${group}.${key}`) ? t(`${group}.${key}`) : key);

  return (
    <>
      <PageTitle title={nav("activity")} text={t("intro")} />
      <Panel>
        {data.length === 0 ? <Empty>{t("empty")}</Empty> : (
          <Table head={[t("when"), t("who"), t("what"), t("fields")]}>
            {data.map((row) => (
              <tr key={row.id}>
                <td className="whitespace-nowrap">{show.time(row.created_at)}</td>
                <td>{actor(row.actor_id)}</td>
                <td>{label("actions", row.action)} · {label("entities", row.entity)}<span className="block font-mono text-xs break-all text-muted">{row.entity_id}</span></td>
                <td className="text-sm text-muted">{row.changed.join(", ") || "–"}</td>
              </tr>
            ))}
          </Table>
        )}
        <Pages path="/activity" page={page} total={count ?? 0} size={PAGE_SIZE} />
      </Panel>
    </>
  );
}
