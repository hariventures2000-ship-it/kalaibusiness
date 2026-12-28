import type { ReactNode } from "react";

/** The frame for the store's information and policy pages. */
export function InfoPage({ eyebrow, title, intro, children, aside }: { eyebrow: string; title: string; intro?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="eco-container py-10 sm:py-14">
      <header className="mb-8 max-w-3xl">
        <p className="eco-eyebrow mb-2">{eyebrow}</p>
        <h1 className="eco-display text-[clamp(2rem,1.5rem+2vw,3rem)] text-[var(--eco-forest)]">{title}</h1>
        {intro && <p className="mt-3 text-[1.08rem] text-muted">{intro}</p>}
      </header>
      <div className={aside ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]" : ""}>
        <div className="eco-card eco-prose max-w-3xl p-6 sm:p-9">{children}</div>
        {aside}
      </div>
    </div>
  );
}
