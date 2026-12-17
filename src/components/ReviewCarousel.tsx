"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Children, useRef, type ReactNode } from "react";

/** Swipeable row of cards with previous and next buttons. */
export function ReviewCarousel({ children, label }: { children: ReactNode; label: string }) {
  const t = useTranslations("reviews");
  const track = useRef<HTMLUListElement>(null);

  function move(direction: 1 | -1) {
    const list = track.current;
    const card = list?.firstElementChild as HTMLElement | null;
    if (!list || !card) return;
    const atEnd = list.scrollLeft + list.clientWidth >= list.scrollWidth - 8;
    const atStart = list.scrollLeft <= 8;
    const step = card.offsetWidth + 20;
    const left = direction === 1 ? (atEnd ? 0 : list.scrollLeft + step) : atStart ? list.scrollWidth : list.scrollLeft - step;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({ left, behavior: reduced ? "auto" : "smooth" });
  }

  const arrow =
    "grid size-12 place-items-center rounded-full border border-line bg-[var(--glass)] transition hover:border-accent hover:text-accent active:scale-95";

  return (
    <div role="group" aria-roledescription="carousel" aria-label={label}>
      <ul
        ref={track}
        tabIndex={0}
        aria-label={label}
        className="-mx-2 flex snap-x snap-mandatory gap-5 overflow-x-auto px-2 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {Children.map(children, (child) => (
          <li className="w-[min(86%,30rem)] shrink-0 snap-start scroll-ml-2">{child}</li>
        ))}
      </ul>
      <div className="mt-5 flex gap-3">
        <button type="button" onClick={() => move(-1)} aria-label={t("previous")} className={arrow}>
          <ArrowLeft aria-hidden="true" className="size-5" />
        </button>
        <button type="button" onClick={() => move(1)} aria-label={t("next")} className={arrow}>
          <ArrowRight aria-hidden="true" className="size-5" />
        </button>
      </div>
    </div>
  );
}
