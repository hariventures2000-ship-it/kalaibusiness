import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { signOutOthers } from "@/actions/auth";
import { ActionButton } from "@/components/Form";
import { Empty, PageTitle, Panel, Stat, StatGrid, Table } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { need } from "@/lib/data";
import { describeLog } from "@/lib/log";
import { getShow, indiaDay } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

const sensitive = ["user_roles", "profiles", "company_settings", "vehicle_pricing", "payments", "refunds"];

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("security") };
}

export default async function SecurityPage() {
  const owner = await requireOwner();
  const t = await getTranslations("security");
  const log = await getTranslations("log");
  const nav = await getTranslations("nav");
  const show = await getShow();
  const supabase = await createClient();
  const week = indiaDay(-6).toISOString();
  const count = async (action: string) => {
    const { count: total, error } = await supabase.from("activity_logs").select("id", { count: "exact", head: true }).eq("entity", "security").eq("action", action).gte("created_at", week);
    if (error) throw new Error(error.message);
    return show.count(total ?? 0);
  };
  const [signIns, failed, denied, events, changes] = await Promise.all([
    count("sign_in"), count("sign_in_failed"), count("access_denied"),
    supabase.from("activity_logs").select("id, actor_id, action, entity, reason, created_at").eq("entity", "security").order("id", { ascending: false }).limit(20).then(need),
    supabase.from("activity_logs").select("id, action, entity, changed, created_at").in("entity", sensitive).order("id", { ascending: false }).limit(10).then(need),
  ]);
  const text = await describeLog();
  return (
    <>
      <PageTitle title={nav("security")} text={t("intro")} />
      <div className="grid gap-6">
        <StatGrid label={t("week")}>
          <Stat label={t("signIns")} value={signIns} note={t("week")} />
          <Stat label={t("failed")} value={failed} note={t("week")} />
          <Stat label={t("denied")} value={denied} note={t("week")} />
        </StatGrid>
        <Panel title={t("account")}>
          <p className="mb-4 text-muted">{t("accountText", { email: owner.email })}</p>
          <div className="flex flex-wrap items-start gap-3">
            <Link href="/account" className="button button-quiet">{t("changePassword")}</Link>
            <ActionButton action={signOutOthers} label={t("signOutOthers")} confirm={t("signOutOthersConfirm")} />
          </div>
          <p className="mt-4 text-sm text-muted">{t("mfa")}</p>
        </Panel>
        <Panel title={t("events")}>
          {events.length === 0 ? <Empty>{t("eventsEmpty")}</Empty> : (
            <Table head={[log("when"), log("what"), t("who")]}>
              {events.map((row) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap">{show.time(row.created_at)}</td>
                  <td>{text(row)}</td>
                  <td className="text-muted">{row.actor_id === owner.id ? owner.name : row.actor_id ? <Link href={`/customers/${row.actor_id}`} className="link">{t("otherAccount")}</Link> : null} {row.reason}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
        <Panel title={t("changes")} action={<Link href="/activity" className="link">{nav("activity")}</Link>}>
          {changes.length === 0 ? <Empty>{log("empty")}</Empty> : (
            <Table head={[log("when"), log("what"), log("fields")]}>
              {changes.map((row) => (
                <tr key={row.id}><td className="whitespace-nowrap">{show.time(row.created_at)}</td><td>{text(row)}</td><td className="text-sm text-muted">{row.changed.join(", ") || "–"}</td></tr>
              ))}
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}
