import type { ReactNode } from "react";

/** Title row for an account page, with an optional action on the right. */
export function PageTitle({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="display text-[clamp(1.6rem,1.2rem+1.9vw,2.6rem)] break-words lang-ta:text-[clamp(1.4rem,1.1rem+1.4vw,2.1rem)]">{title}</h1>
        {text && <p className="mt-2 text-lg text-muted">{text}</p>}
      </div>
      {action}
    </div>
  );
}

export function Panel({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`glass rounded-3xl p-5 sm:p-7 ${className}`}>
      <div className="relative">
        {title && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="card-title text-xl sm:text-2xl">{title}</h2>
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
};

export function StatusPill({ status, children }: { status: string; children: ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 rounded-full px-3 py-1 text-sm font-medium whitespace-nowrap ${tones[statusTone[status] ?? "quiet"]}`}>{children}</span>
  );
}
