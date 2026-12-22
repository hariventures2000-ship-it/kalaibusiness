import { getTranslations } from "next-intl/server";
import { PageTitle, Panel, Pill } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { isRazorpayConfigured } from "@/lib/razorpay";
import { getShow } from "@/lib/show";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("integrations") };
}

/**
 * What is connected, judged only by what this server can see: its own settings and records in the
 * database. Anything set up on the public website is described as such, never shown as working.
 */
export default async function IntegrationsPage() {
  await requireOwner();
  const t = await getTranslations("integration");
  const nav = await getTranslations("nav");
  const show = await getShow();
  const supabase = await createClient();
  const [{ data: settings }, { data: paid }, { data: route }] = await Promise.all([
    supabase.from("company_settings").select("online_payment_enabled").single(),
    supabase.from("payments").select("created_at").eq("method", "online").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("bookings").select("created_at").eq("route_source", "maps").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const on = "active", off = "inactive", elsewhere = "pending";
  const rows: { key: string; state: string; label: string; note?: string }[] = [
    { key: "database", state: on, label: t("connected") },
    { key: "serverKey", state: createServiceClient() ? on : off, label: createServiceClient() ? t("set") : t("missing") },
    { key: "razorpay", state: isRazorpayConfigured ? on : off, label: isRazorpayConfigured ? t("set") : t("missing"), note: settings?.online_payment_enabled ? t("onlineOn") : t("onlineOff") },
    { key: "webhook", state: paid ? on : elsewhere, label: paid ? t("seen", { date: show.date(paid.created_at) }) : t("notSeen") },
    { key: "maps", state: route ? on : elsewhere, label: route ? t("seen", { date: show.date(route.created_at) }) : t("notSeen") },
    { key: "google", state: elsewhere, label: t("inSupabase") },
    { key: "email", state: elsewhere, label: t("inSupabase") },
    { key: "messages", state: off, label: t("notBuilt") },
  ];
  return (
    <>
      <PageTitle title={nav("integrations")} text={t("intro")} />
      <Panel>
        <ul className="divide-y divide-line">
          {rows.map(({ key, state, label, note }) => (
            <li key={key} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 py-4">
              <div className="min-w-0 flex-1 basis-72"><p className="font-semibold">{t(`names.${key}`)}</p><p className="text-muted">{t(`texts.${key}`)}</p>{note && <p className="mt-1 text-sm text-muted">{note}</p>}</div>
              <Pill status={state}>{label}</Pill>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
