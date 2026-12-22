import type { ReactNode } from "react";

/** Title row for an account page, with an optional action on the right. */
export function PageTitle({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="card-title text-[clamp(1.45rem,1.2rem+1vw,1.95rem)] break-words lang-ta:text-[clamp(1.25rem,1.1rem+0.8vw,1.6rem)]">{title}</h1>
        {text && <p className="mt-1.5 max-w-[70ch] text-muted">{text}</p>}
      </div>
      {action}
    </div>
  );
}

export function Panel({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`surface rounded-2xl p-5 sm:p-6 ${className}`}>
      <div className="relative">
        {title && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="card-title text-lg sm:text-xl">{title}</h2>
            {action}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-5 rounded-2xl border border-dashed border-line px-5 py-10 text-center text-muted">
      <p className="max-w-[46ch]">{children}</p>
      {action}
    </div>
  );
}

const tones = {
  waiting: "bg-[#ffb86b]/15 text-[#ffcf99]",
  active: "bg-[#38d9f8]/15 text-[#8be9ff]",
  good: "bg-[#7be8a4]/15 text-[#a5f3c1]",
  bad: "bg-[#ff6b7a]/15 text-[#ffb3bb]",
  quiet: "bg-white/10 text-[#d5d8ea]",
};

const statusTone: Record<string, keyof typeof tones> = {
  pending: "waiting", new: "waiting", in_progress: "active", responded: "good", closed: "quiet",
  confirmed: "good", vehicle_assigned: "active", driver_assigned: "active", trip_started: "active",
  trip_completed: "good", cancelled: "bad", rejected: "bad",
  awaiting_payment: "waiting", payment_failed: "bad", driver_accepted: "active", driver_en_route: "active", driver_arrived: "active",
  cancellation_requested: "waiting",
  // Payment states
  paid: "good", partially_paid: "waiting", refund_pending: "waiting", partially_refunded: "quiet", refunded: "quiet",
  requested: "waiting", processing: "waiting", processed: "good", failed: "bad",
};

export function StatusPill({ status, children }: { status: string; children: ReactNode }) {
  return (
    <span className={`inline-flex max-w-full shrink-0 rounded-full px-3 py-1 text-sm font-medium sm:whitespace-nowrap ${tones[statusTone[status] ?? "quiet"]}`}>{children}</span>
  );
}
