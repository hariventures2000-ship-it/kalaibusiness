import { getTranslations } from "next-intl/server";
import { setSubscriber } from "@/actions/eco";
import { ActionButton } from "@/components/Form";
import { Empty, Filters, PageTitle, Pages, Panel, Pill, Search, Table } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { cleanSearch, need, oneOf, PAGE_SIZE, pageOf } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("eco.tabs"))("subscribers") };
}

/** People who asked for store news, from the newsletter box and the bulk enquiry form. */
export default async function EcoSubscribers({ searchParams }: PageProps<"/eco/subscribers">) {
  await requireOwner();
  const params = await searchParams;
  const status = oneOf(params.status, ["unsubscribed"] as const) ?? "subscribed";
  const q = cleanSearch(params.q);
  const page = pageOf(params.page);
  const [t, show, supabase] = await Promise.all([getTranslations("eco.subscribers"), getShow(), createClient()]);
  let query = supabase.from("eco_newsletter_subscribers").select("id, email, status, created_at, user_id", { count: "exact" })
    .eq("status", status).order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.ilike("email", `%${q}%`);
  const result = await query;
  const rows = need(result);
  return (
    <>
      <PageTitle title={t("title")} text={t("text", { count: result.count ?? 0 })} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Filters path="/eco/subscribers" param="status" current={status === "subscribed" ? "" : status} options={[{ value: "unsubscribed", label: t("unsubscribed") }]} />
        <Search path="/eco/subscribers" value={q} keep={{ status: status === "subscribed" ? undefined : status }} />
      </div>
      <Panel>
        {rows.length === 0 ? <Empty>{t("none")}</Empty> : (
          <Table head={[t("email"), t("since"), t("status"), ""]}>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="break-all">{row.email}{row.user_id && <span className="block text-sm text-muted">{t("hasAccount")}</span>}</td>
                <td className="whitespace-nowrap">{show.date(row.created_at)}</td>
                <td><Pill status={row.status === "subscribed" ? "active" : "inactive"}>{t(row.status)}</Pill></td>
                <td><ActionButton action={setSubscriber} fields={{ id: row.id, status: row.status === "subscribed" ? "unsubscribed" : "subscribed" }}
                  label={row.status === "subscribed" ? t("remove") : t("restore")} /></td>
              </tr>
            ))}
          </Table>
        )}
        <Pages path="/eco/subscribers" page={page} total={result.count ?? 0} size={PAGE_SIZE} keep={{ status: status === "subscribed" ? undefined : status, q: q || undefined }} />
      </Panel>
    </>
  );
}
