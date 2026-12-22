import { AlertTriangle, CarFront } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { TripCard } from "@/components/TripCard";
import { Empty, PageTitle, Panel, Pill } from "@/components/ui";
import { requireDriver } from "@/lib/access";
import { getShow, indiaDate, indiaDay } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";
import { getTrips, sortTrips } from "@/lib/trips";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("dashboard") };
}

export default async function DashboardPage() {
  const account = await requireDriver();
  const { driver } = account;
  const t = await getTranslations("dashboard");
  const status = await getTranslations("account.status");
  const show = await getShow();
  const supabase = await createClient();
  const [trips, declines, documents, notes] = await Promise.all([
    getTrips(),
    supabase.from("assignment_declines").select("id", { count: "exact", head: true }),
    supabase.from("driver_documents").select("status, expires_on"),
    supabase.from("notifications").select("id, type, data, read_at, created_at").eq("user_id", account.id).order("created_at", { ascending: false }).limit(5),
  ]);
  const { awaiting, active, upcoming, completed, next } = sortTrips(trips);
  const today = indiaDate(new Date());
  const todays = trips.filter((trip) => indiaDate(new Date(trip.starts_at)) === today && trip.status !== "trip_completed");
  const soon = indiaDate(indiaDay(30));

  const alerts: string[] = [];
  if (driver.licence_expiry && driver.licence_expiry < today) alerts.push(t("alerts.licenceExpired"));
  else if (driver.licence_expiry && driver.licence_expiry <= soon) alerts.push(t("alerts.licenceSoon", { date: show.date(driver.licence_expiry) }));
  const rejected = (documents.data ?? []).filter((item) => item.status === "rejected").length;
  if (rejected) alerts.push(t("alerts.documentsRejected", { count: rejected }));
  if (awaiting.length) alerts.push(t("alerts.awaiting", { count: awaiting.length }));

  const cards = [
    { label: t("cards.today"), value: todays.length, href: "/upcoming" },
    { label: t("cards.awaiting"), value: awaiting.length, href: "/assignments" },
    { label: t("cards.upcoming"), value: upcoming.length, href: "/upcoming" },
    { label: t("cards.completed"), value: completed.length, href: "/history" },
    { label: t("cards.declined"), value: declines.count ?? 0, href: "/history" },
  ];
  const notices = await getTranslations("notifications.types");

  return (
    <>
      <PageTitle title={t("hello", { name: driver.full_name.split(" ")[0] })} text={t("intro")} action={<Pill status={driver.status}>{status(driver.status)}</Pill>} />

      {alerts.length > 0 && (
        <ul className="mb-6 grid gap-2">
          {alerts.map((text) => (
            <li key={text} className="flex items-start gap-3 rounded-xl border border-[#ffb86b]/40 bg-[#ffb86b]/10 px-4 py-3">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[#ffcf99]" /> {text}
            </li>
          ))}
        </ul>
      )}

      {/* Trips are shown only to active drivers, so counts would read zero for anyone else. */}
      {account.canOperate && <ul className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {cards.map(({ label, value, href }) => (
          <li key={label}>
            <Link href={href} className="panel flex h-full flex-col justify-between gap-2 p-4 hover:border-cyan">
              <span className="text-sm text-muted">{label}</span>
              <span className="title text-3xl">{show.count(value)}</span>
            </Link>
          </li>
        ))}
      </ul>}

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="grid content-start gap-6">
          {active && (
            <section aria-labelledby="active-title">
              <h2 id="active-title" className="title mb-3 text-xl">{t("activeTrip")}</h2>
              <TripCard trip={active} canOperate={account.canOperate} />
              <Link href="/active" className="button mt-3 min-h-12">{t("openActive")}</Link>
            </section>
          )}
          <section aria-labelledby="next-title">
            <h2 id="next-title" className="title mb-3 text-xl">{t("nextTrip")}</h2>
            {next ? <TripCard trip={next} canOperate={account.canOperate} /> : <Panel><Empty>{account.canOperate ? t("noNext") : t("noNextInactive")}</Empty></Panel>}
          </section>
        </div>
        <div className="grid content-start gap-6">
          <Panel title={t("vehicle")}>
            {driver.vehicle ? (
              <div className="flex items-center gap-4">
                <span className="grid size-14 place-items-center rounded-2xl bg-violet-deep"><CarFront aria-hidden="true" className="size-7 text-cyan" /></span>
                <div>
                  <p className="font-semibold">{driver.vehicle.name}</p>
                  <p className="text-sm text-muted">{[driver.vehicle.model, driver.vehicle.registration_number].filter(Boolean).join(" · ")}</p>
                </div>
              </div>
            ) : <p className="text-muted">{t("noVehicle")}</p>}
          </Panel>
          <Panel title={t("recent")} action={<Link href="/notifications" className="link text-sm">{t("all")}</Link>}>
            {(notes.data ?? []).length === 0 ? <Empty>{t("noNotifications")}</Empty> : (
              <ul className="divide-y divide-line">
                {(notes.data ?? []).map((item) => (
                  <li key={item.id} className={`py-2.5 ${item.read_at ? "text-muted" : ""}`}>
                    {notices.has(item.type) ? notices(item.type, { reference: (item.data as { reference?: string }).reference ?? "" }) : notices("other")}
                    <span className="block text-sm text-muted">{show.time(item.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
