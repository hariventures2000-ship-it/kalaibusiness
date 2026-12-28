import { ArrowRight, BellRing, CalendarClock, CarFront, MessageSquareText, Navigation, Plus } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import Image from "next/image";
import type { CSSProperties } from "react";
import { Empty, Panel, StatusPill } from "@/components/account/Panel";
import { BookingTable, MoreLink, NotificationList, StatCard } from "@/components/account/Widgets";
import { buttonClass } from "@/components/ui/Button";
import { SiteLink } from "@/components/ui/SiteLink";
import { businesses, type BusinessSlug } from "@/data/businesses";
import { requireAccount } from "@/lib/auth";
import { countUnread, getAvatarUrl, getBookingCounts, getBookings, getEnquiries, getNotifications } from "@/lib/customer";

const workspaces: Record<BusinessSlug, string> = {
  "kalai-travels": "/dashboard/travels",
  "kalai-eco-plates": "/dashboard/eco-plates",
  "kalai-construction": "/businesses/kalai-construction",
};

/** Morning, afternoon, or evening in India. */
function partOfDay(now: Date): "Morning" | "Afternoon" | "Evening" {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(now));
  return hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
}

export default async function DashboardPage() {
  const { profile, role } = await requireAccount("/dashboard");
  const t = await getTranslations("dashboard");
  const format = await getFormatter();
  const [counts, bookings, active, enquiries, notifications, unread, photo] = await Promise.all([
    getBookingCounts(profile.id),
    getBookings(profile.id, 5),
    getBookings(profile.id, { group: "active", limit: 1 }),
    getEnquiries(profile.id, undefined, 5),
    getNotifications(profile.id, { limit: 4 }),
    countUnread(profile.id),
    getAvatarUrl(profile.avatar_path),
  ]);
  const openRequests = enquiries.filter((item) => item.status === "new" || item.status === "in_progress").length;
  const now = new Date();
  const name = profile.full_name.split(" ")[0];
  const picture = photo ?? profile.avatar_url;

  return (
    <>
      <section aria-labelledby="welcome" className="surface relative overflow-hidden rounded-2xl p-5 sm:p-7">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(60rem_20rem_at_100%_0%,rgb(139_92_246/0.22),transparent_60%),radial-gradient(40rem_16rem_at_0%_100%,rgb(56_217_248/0.10),transparent_60%)]" />
        <div className="relative flex flex-wrap items-center gap-5">
          {picture ? (
            <Image src={picture} alt="" width={128} height={128} unoptimized referrerPolicy="no-referrer" className="size-16 rounded-2xl object-cover ring-2 ring-white/15 sm:size-[4.5rem]" />
          ) : (
            <span aria-hidden="true" className="card-title grid size-16 place-items-center rounded-2xl bg-violet-deep text-2xl sm:size-[4.5rem]">
              {(profile.full_name || profile.email || "?").slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted">
              <time dateTime={now.toISOString().slice(0, 10)}>{format.dateTime(now, { dateStyle: "full", timeZone: "Asia/Kolkata" })}</time>
            </p>
            <h1 id="welcome" className="card-title mt-1 text-[clamp(1.4rem,1.15rem+1vw,1.9rem)] break-words">
              {name ? t(`overview.greeting${partOfDay(now)}`, { name }) : t("welcomePlain")}
            </h1>
            <p className="mt-1 text-muted">{t("overview.intro")}</p>
          </div>
          <div className="flex w-full flex-wrap gap-2.5 sm:w-auto">
            <SiteLink href="/dashboard/travels/book" className={buttonClass("primary", "!min-h-11 !px-5 !py-2")}>
              <Plus aria-hidden="true" className="size-4" /> {t("overview.bookVehicle")}
            </SiteLink>
            <SiteLink href="/dashboard/help" className={buttonClass("glass", "!min-h-11 !px-5 !py-2")}>
              <MessageSquareText aria-hidden="true" className="size-4" /> {t("overview.sendEnquiry")}
            </SiteLink>
          </div>
        </div>
        {role === "SUPER_ADMIN" && <p className="relative mt-5 rounded-xl border border-cyan/40 bg-cyan/10 p-3.5 text-[0.95rem]">{t("ownerNote")}</p>}
      </section>

      <h2 className="sr-only">{t("overview.summary")}</h2>
      <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard icon={CalendarClock} label={t("overview.stats.upcoming")} value={counts.upcoming} tone="violet" href="/dashboard/bookings?group=upcoming" />
        <StatCard icon={Navigation} label={t("overview.stats.active")} value={counts.active} tone="cyan" href="/dashboard/travels/track" />
        <StatCard icon={MessageSquareText} label={t("overview.stats.openRequests")} value={openRequests} tone="green" href="/dashboard/bookings#requests" />
        <StatCard icon={BellRing} label={t("overview.stats.unread")} value={unread} tone="amber" href="/dashboard/notifications" />
      </div>

      {active[0] && (
        <SiteLink
          href={`/dashboard/travels/${active[0].reference}/track`}
          className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl border border-cyan/40 bg-cyan/10 p-4 transition-colors hover:bg-cyan/15 sm:p-5"
        >
          <span className="relative grid size-11 place-items-center rounded-xl bg-cyan/20 text-cyan">
            <CarFront aria-hidden="true" className="size-5" />
            <span aria-hidden="true" className="absolute -top-1 -right-1 size-3 animate-ping rounded-full bg-cyan" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{t("overview.activeTrip", { reference: active[0].reference })}</span>
            <span className="block text-[0.95rem] break-words text-muted">{active[0].pickup_location} → {active[0].drop_location}</span>
          </span>
          <span className="inline-flex items-center gap-2 font-semibold text-cyan">{t("overview.trackNow")} <ArrowRight aria-hidden="true" className="size-4" /></span>
        </SiteLink>
      )}

      <section aria-labelledby="businesses" className="mt-8">
        <h2 id="businesses" className="card-title mb-4 text-lg sm:text-xl">{t("overview.businesses")}</h2>
        <ul className="grid gap-4 md:grid-cols-3">
          {businesses.map(({ slug, name, icon: Icon, accent, paneImage }) => (
            <li key={slug} style={{ "--accent": accent } as CSSProperties}>
              <SiteLink href={workspaces[slug]} className="group surface flex h-full flex-col overflow-hidden rounded-2xl transition-[border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-white/20 motion-reduce:hover:translate-y-0">
                <span className="relative block aspect-[16/9] overflow-hidden">
                  <Image src={paneImage} alt="" fill placeholder="blur" sizes="(min-width: 80rem) 26rem, (min-width: 48rem) 33vw, 100vw" className="object-cover transition-transform duration-700 ease-out-soft group-hover:scale-105 motion-reduce:group-hover:scale-100" />
                  <span aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-[#0d1128] via-[#0d1128]/30 to-transparent" />
                  <span className="absolute bottom-3 left-4 grid size-10 place-items-center rounded-xl border border-white/20 bg-ink/70 backdrop-blur">
                    <Icon aria-hidden="true" className="size-5 text-accent" />
                  </span>
                </span>
                <span className="flex flex-1 flex-col p-5">
                  <span className="card-title block text-lg">{name}</span>
                  <span className="mt-1.5 block flex-1 text-[0.95rem] text-muted">{t(`overview.cards.${slug}`)}</span>
                  <span className="mt-4 inline-flex items-center gap-2 text-[0.95rem] font-semibold text-accent">
                    {t(`overview.explore.${slug}`)}
                    <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
                  </span>
                </span>
              </SiteLink>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-8 grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Panel title={t("overview.recentBookings")} action={counts.total > 0 && <MoreLink href="/dashboard/bookings">{t("viewAll")}</MoreLink>}>
          <BookingTable
            bookings={bookings}
            empty={<>{t("overview.bookingsEmpty")} <SiteLink href="/dashboard/travels/book" className="font-semibold text-cyan underline-offset-4 hover:underline">{t("overview.bookVehicle")}</SiteLink></>}
          />
        </Panel>
        <div className="grid content-start gap-5">
          <Panel title={t("overview.requests")} action={enquiries.length > 0 && <MoreLink href="/dashboard/bookings#requests">{t("viewAll")}</MoreLink>}>
            {enquiries.length === 0 ? <Empty>{t("overview.requestsEmpty")}</Empty> : (
              <ul className="divide-y divide-line">
                {enquiries.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="min-w-0">
                      <span className="block font-medium break-words">{item.subject}</span>
                      <span className="block text-sm text-muted">
                        {t(item.kind === "quotation" ? "module.kindQuotation" : "module.kindEnquiry")} · {format.dateTime(new Date(item.created_at), { dateStyle: "medium" })}
                      </span>
                    </span>
                    <StatusPill status={item.status}>{t(`enquiryStatus.${item.status}`)}</StatusPill>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title={t("overview.latestNotifications")} action={notifications.length > 0 && <MoreLink href="/dashboard/notifications">{t("viewAll")}</MoreLink>}>
            <NotificationList items={notifications} empty={t("notificationsEmpty")} />
          </Panel>
        </div>
      </div>
    </>
  );
}
