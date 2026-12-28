import { ArrowRight, Search } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { markNotificationRead } from "@/actions/account";
import type { Booking } from "@/lib/booking";
import type { Notification } from "@/lib/customer";
import { formatMoney } from "@/lib/money";
import { SiteLink } from "../ui/SiteLink";
import { Empty, StatusPill } from "./Panel";

const tones = {
  violet: "from-violet/25 text-[#c4b5fd]",
  cyan: "from-cyan/20 text-[#8be9ff]",
  green: "from-[#7be8a4]/20 text-[#a5f3c1]",
  amber: "from-[#ffb86b]/20 text-[#ffcf99]",
  rose: "from-[#ff6b7a]/20 text-[#ffb3bb]",
};

/** One number with its label. The number always comes from the database. */
export function StatCard({ icon: Icon, label, value, tone = "violet", href }: { icon: LucideIcon; label: string; value: number | string; tone?: keyof typeof tones; href?: string }) {
  const body = (
    <>
      <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-xl bg-linear-to-br to-transparent ${tones[tone]}`}>
        <Icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-[0.9rem] leading-snug text-muted">{label}</span>
        <span className="card-title mt-0.5 block text-2xl tabular-nums">{value}</span>
      </span>
    </>
  );
  // Icon above the number on phones, so two cards fit side by side.
  const box = "surface flex flex-col items-start gap-3 rounded-2xl p-4 min-[30rem]:flex-row min-[30rem]:items-center min-[30rem]:gap-4 sm:p-5";
  return href ? (
    <SiteLink href={href} className={`${box} transition-colors duration-200 hover:border-white/20`}>{body}</SiteLink>
  ) : (
    <div className={box}>{body}</div>
  );
}

/** Links that switch between groups of records, kept in the address so they can be shared and reloaded. */
export function FilterTabs({ label, options, current, path, extra = {} }: {
  label: string; options: { value: string; label: string; count?: number }[]; current: string; path: string; extra?: Record<string, string>;
}) {
  return (
    <nav aria-label={label} className="-mx-1 max-w-full min-w-0 overflow-x-auto px-1 [scrollbar-width:none]">
      <ul className="flex w-max gap-1 rounded-xl border border-line bg-black/20 p-1">
        {options.map(({ value, label: name, count }) => {
          const query = new URLSearchParams({ ...extra, ...(value === "all" ? {} : { group: value }) }).toString();
          const active = value === current;
          return (
            <li key={value}>
              <SiteLink
                href={`${path}${query ? `?${query}` : ""}`}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-10 items-center gap-2 rounded-lg px-3.5 text-sm whitespace-nowrap transition-colors ${active ? "bg-violet-deep font-medium text-white" : "text-muted hover:text-white"}`}
              >
                {name}
                {count !== undefined && <span className={`rounded-full px-1.5 text-xs tabular-nums ${active ? "bg-white/20" : "bg-white/8"}`}>{count}</span>}
              </SiteLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** A plain search form: works without JavaScript and keeps the current filter. */
export async function SearchForm({ action, value, keep = {} }: { action: string; value?: string; keep?: Record<string, string> }) {
  const t = await getTranslations("dashboard.bookings");
  return (
    <form action={action} role="search" className="flex min-w-[min(100%,16rem)] flex-1 items-center gap-2 sm:max-w-sm">
      {Object.entries(keep).map(([name, keepValue]) => <input key={name} type="hidden" name={name} value={keepValue} />)}
      <label className="relative min-w-0 flex-1">
        <span className="sr-only">{t("search")}</span>
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <input
          type="search"
          name="q"
          defaultValue={value}
          maxLength={60}
          placeholder={t("search")}
          className="min-h-11 w-full rounded-xl border border-line bg-black/25 pr-3 pl-9 text-[0.95rem] outline-none placeholder:text-muted/80 focus:border-cyan"
        />
      </label>
      <button type="submit" className="min-h-11 rounded-xl border border-line px-4 text-sm font-medium hover:border-white/30">{t("searchButton")}</button>
    </form>
  );
}

/** Bookings as a table on wide screens and as cards on phones. */
export async function BookingTable({ bookings, empty }: { bookings: Booking[]; empty: ReactNode }) {
  const t = await getTranslations("booking");
  const list = await getTranslations("dashboard.bookings");
  const format = await getFormatter();
  if (bookings.length === 0) return <Empty>{empty}</Empty>;
  const locale = await getLocale();
  const money = (value: number | null) => (value == null ? "—" : formatMoney(locale, value));
  const when = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  // Sized by the box it sits in, not the screen: a table where there is room, cards otherwise.
  return (
    <div className="@container">
      <table className="hidden w-full text-left text-[0.95rem] @3xl:table">
        <thead className="text-sm text-muted">
          <tr className="border-b border-line">
            <th scope="col" className="py-2.5 pr-4 font-medium">{list("reference")}</th>
            <th scope="col" className="py-2.5 pr-4 font-medium">{list("route")}</th>
            <th scope="col" className="py-2.5 pr-4 font-medium">{list("date")}</th>
            <th scope="col" className="py-2.5 pr-4 font-medium">{list("status")}</th>
            <th scope="col" className="py-2.5 text-right font-medium">{list("amount")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {bookings.map((booking) => (
            <tr key={booking.id} className="group relative transition-colors hover:bg-white/[0.03]">
              <td className="py-3 pr-4 align-top">
                <SiteLink href={`/dashboard/travels/${booking.reference}`} className="font-semibold whitespace-nowrap text-cyan after:absolute after:inset-0 hover:underline">
                  {booking.reference}
                </SiteLink>
                <span className="block text-sm text-muted">{t(`tripTypes.${booking.trip_type}`)}</span>
              </td>
              <td className="max-w-[22rem] py-3 pr-4 align-top">
                <span className="line-clamp-2 break-words">{t("review.routeValue", { pickup: booking.pickup_location, drop: booking.drop_location })}</span>
                <span className="block text-sm text-muted">{booking.vehicle_name}</span>
              </td>
              <td className="py-3 pr-4 align-top whitespace-nowrap">{when(booking.starts_at)}</td>
              <td className="py-3 pr-4 align-top">
                <StatusPill status={booking.status}>{t(`status.${booking.status}`)}</StatusPill>
                <span className="mt-1 block text-sm text-muted">{t(`paymentStatus.${booking.payment_status}`)}</span>
              </td>
              <td className="py-3 text-right align-top tabular-nums">{money(booking.final_fare ?? booking.estimated_total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="grid gap-3 @xl:grid-cols-2 @3xl:hidden">
        {bookings.map((booking) => (
          <li key={booking.id}>
            <SiteLink href={`/dashboard/travels/${booking.reference}`} className="block rounded-xl border border-line bg-black/15 p-4 transition-colors hover:border-white/25">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-cyan">{booking.reference}</span>
                <StatusPill status={booking.status}>{t(`status.${booking.status}`)}</StatusPill>
              </span>
              <span className="mt-2 block break-words">{t("review.routeValue", { pickup: booking.pickup_location, drop: booking.drop_location })}</span>
              <span className="mt-1 block text-sm text-muted">{when(booking.starts_at)} · {booking.vehicle_name}</span>
              <span className="mt-2 flex justify-between text-sm">
                <span className="text-muted">{t(`paymentStatus.${booking.payment_status}`)}</span>
                <span className="tabular-nums">{money(booking.final_fare ?? booking.estimated_total)}</span>
              </span>
            </SiteLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Where a notification leads when opened. */
export function notificationHref(item: Notification): string | null {
  if (item.data.reference) return `/dashboard/travels/${item.data.reference}`;
  if (item.data.number && item.type.startsWith("eco_")) return `/businesses/kalai-eco-plates/orders/${item.data.number}`;
  return ["enquiry_responded", "quotation_sent"].includes(item.type) ? "/dashboard/help" : null;
}

export async function NotificationList({ items, empty }: { items: Notification[]; empty: string }) {
  const t = await getTranslations("dashboard");
  const format = await getFormatter();
  if (items.length === 0) return <Empty>{empty}</Empty>;
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => {
        const key = `notificationTypes.${item.type}`;
        const message = t.has(key) ? t(key, { reference: item.data.reference ?? "", subject: item.data.subject ?? "", number: item.data.number ?? "" }) : t("notificationTypes.other");
        const href = notificationHref(item);
        return (
          <li key={item.id} className="flex items-start gap-3.5 py-3.5 first:pt-0 last:pb-0">
            <span aria-hidden="true" className={`mt-2 size-2.5 shrink-0 rounded-full ${item.read_at ? "bg-white/20" : "bg-cyan shadow-[0_0_0_4px_rgb(56_217_248/0.15)]"}`} />
            <div className="min-w-0 flex-1">
              <p className={`break-words ${item.read_at ? "text-muted" : "font-medium"}`}>
                {!item.read_at && <span className="sr-only">{t("new")}: </span>}
                {href ? <SiteLink href={href} className="underline-offset-4 hover:underline">{message}</SiteLink> : message}
              </p>
              <p className="mt-0.5 text-sm text-muted">
                <time dateTime={item.created_at}>{format.dateTime(new Date(item.created_at), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</time>
              </p>
            </div>
            {!item.read_at && (
              <form action={markNotificationRead.bind(null, item.id)}>
                <button type="submit" className="min-h-9 shrink-0 rounded-lg px-2.5 text-sm text-muted hover:bg-white/8 hover:text-white">{t("markOne")}</button>
              </form>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <SiteLink href={href} className="inline-flex items-center gap-1.5 text-sm font-semibold text-cyan underline-offset-4 hover:underline">
      {children} <ArrowRight aria-hidden="true" className="size-4" />
    </SiteLink>
  );
}
