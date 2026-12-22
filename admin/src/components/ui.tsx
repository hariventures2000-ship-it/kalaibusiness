import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { ReactNode } from "react";

export function PageTitle({ title, text, action }: { title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="title text-[clamp(1.5rem,1.2rem+1.4vw,2.2rem)] break-words">{title}</h1>
        {text && <p className="mt-1 text-muted">{text}</p>}
      </div>
      {action && <div className="flex flex-wrap gap-3">{action}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel min-w-0 p-4 sm:p-6 ${className}`}>
      {title && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="title text-lg sm:text-xl">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-muted">{children}</p>;
}

/** Scrolls sideways on its own, so wide tables never stretch the page. */
export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="-mx-4 overflow-x-auto sm:-mx-6" tabIndex={0} role="region" aria-label={head[0]}>
      <table className="w-full min-w-[40rem] text-left [&_td]:min-w-36 [&_td]:px-4 [&_td]:py-3 [&_td]:align-top sm:[&_td]:px-6 [&_th]:px-4 [&_th]:pb-2.5 [&_th]:font-medium sm:[&_th]:px-6">
        <thead className="border-b border-line text-sm whitespace-nowrap text-muted">
          <tr>{head.map((label) => <th key={label} scope="col">{label}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

const tones: Record<string, string> = {
  pending: "wait", new: "wait", maintenance: "wait", partially_paid: "wait", draft: "quiet",
  in_progress: "live", vehicle_assigned: "live", driver_assigned: "live", trip_started: "live", invited: "live",
  confirmed: "good", responded: "good", trip_completed: "good", active: "good", paid: "good", published: "good",
  cancelled: "bad", rejected: "bad", disabled: "bad", expired: "bad",
  awaiting_payment: "wait", cancellation_requested: "wait", refund_pending: "wait", requested: "wait", processing: "live", created: "wait",
  driver_accepted: "live", driver_en_route: "live", driver_arrived: "live",
  processed: "good", refunded: "good", partially_refunded: "good",
  payment_failed: "bad", failed: "bad",
  sent: "live", accepted: "good", declined: "bad", planned: "quiet", on_hold: "wait", completed: "good", in_stock: "good", limited: "wait", out_of_stock: "bad", made_to_order: "quiet",
  pending_verification: "wait", unavailable: "wait", approved: "good", suspended: "bad", inactive: "quiet",
};
const toneClass: Record<string, string> = {
  wait: "bg-[#ffb86b]/15 text-[#ffcf99]", live: "bg-[#38d9f8]/15 text-[#8be9ff]", good: "bg-[#7be8a4]/15 text-[#a5f3c1]",
  bad: "bg-[#ff6b7a]/15 text-[#ffb3bb]", quiet: "bg-white/10 text-[#d5d8ea]",
};

export function Pill({ status, children }: { status: string; children: ReactNode }) {
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap ${toneClass[tones[status] ?? "quiet"]}`}>{children}</span>;
}

export function Details({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-line">
      {rows.filter(([, value]) => value !== null && value !== undefined && value !== "" && value !== false).map(([label, value]) => (
        <div key={label} className="grid grid-cols-[minmax(6.5rem,0.45fr)_1fr] gap-4 py-2.5">
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Links that filter a list. The choice lives in the address, so it can be shared and bookmarked. */
export function Filters({ path, param, current, options, keep = {} }: {
  path: string; param: string; current?: string; options: { value: string; label: string }[]; keep?: Record<string, string | undefined>;
}) {
  const t = useTranslations("common");
  return (
    <ul className="flex flex-wrap gap-2">
      {[{ value: "", label: t("all") }, ...options].map(({ value, label }) => {
        const isCurrent = (current ?? "") === value;
        return (
          <li key={value}>
            <Link
              href={withQuery(path, { ...keep, [param]: value })}
              aria-current={isCurrent ? "true" : undefined}
              className={`block rounded-full border px-4 py-2 text-[0.95rem] ${isCurrent ? "border-cyan bg-cyan font-semibold text-ink" : "border-line text-muted hover:border-cyan hover:text-white"}`}
            >
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function Search({ path, value, keep = {} }: { path: string; value: string; keep?: Record<string, string | undefined> }) {
  const t = useTranslations("common");
  return (
    <form action={path} role="search" className="flex w-full gap-2 sm:w-auto">
      {Object.entries(keep).map(([name, item]) => item && <input key={name} type="hidden" name={name} value={item} />)}
      <input type="search" name="q" defaultValue={value} aria-label={t("search")} placeholder={t("search")} className="field sm:!w-64" />
      <button type="submit" className="button button-quiet">{t("search")}</button>
    </form>
  );
}

export function Pages({ path, page, total, size, keep = {} }: { path: string; page: number; total: number; size: number; keep?: Record<string, string | undefined> }) {
  const t = useTranslations("common");
  const last = Math.max(1, Math.ceil(total / size));
  if (last === 1) return null;
  const to = (value: number) => withQuery(path, { ...keep, page: value === 1 ? "" : String(value) });
  return (
    <nav aria-label={t("pages")} className="mt-5 flex items-center justify-between gap-4">
      {page > 1 ? <Link href={to(page - 1)} className="button button-quiet"><ChevronLeft aria-hidden="true" className="size-4" /> {t("previous")}</Link> : <span />}
      <span className="text-muted">{t("pageOf", { page, total: last })}</span>
      {page < last ? <Link href={to(page + 1)} className="button button-quiet">{t("next")} <ChevronRight aria-hidden="true" className="size-4" /></Link> : <span />}
    </nav>
  );
}

export function withQuery(path: string, query: Record<string, string | undefined>) {
  const params = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => Boolean(entry[1])));
  return params.size ? `${path}?${params}` : path;
}

/** One figure. With an address, the whole card is a link to the records behind it. */
export function Stat({ label, value, note, href }: { label: string; value: string; note?: string; href?: string }) {
  const body = (
    <>
      <span className="block text-sm text-muted">{label}</span>
      <span className="title mt-1 block text-2xl break-words">{value}</span>
      {note && <span className="mt-1 block text-sm text-muted">{note}</span>}
    </>
  );
  return href ? <Link href={href} className="panel block h-full p-4 hover:border-cyan">{body}</Link> : <div className="panel h-full p-4">{body}</div>;
}

export const StatGrid = ({ label, children }: { label: string; children: ReactNode }) => (
  <section aria-label={label} className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">{children}</section>
);

/** Pages that belong together, such as Services and Projects. */
export function Tabs({ label, items }: { label: string; items: { href: string; label: string; current?: boolean }[] }) {
  return (
    <nav aria-label={label} className="mb-5 flex flex-wrap gap-2">
      {items.map((item) => (
        <Link key={item.href} href={item.href} aria-current={item.current ? "page" : undefined}
          className={`rounded-full border px-4 py-2 text-[0.95rem] ${item.current ? "border-cyan bg-cyan font-semibold text-ink" : "border-line text-muted hover:border-cyan hover:text-white"}`}>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
