"use client";

import { BellRing, CalendarRange, History, LayoutGrid, LifeBuoy, MapPinned, PlusCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { usePathname } from "@/i18n/navigation";
import { SiteLink } from "../ui/SiteLink";

const items = [
  { href: "/dashboard/travels", key: "overview", icon: LayoutGrid },
  { href: "/dashboard/travels/book", key: "book", icon: PlusCircle },
  { href: "/dashboard/travels/bookings", key: "bookings", icon: CalendarRange },
  { href: "/dashboard/travels/track", key: "track", icon: MapPinned },
  { href: "/dashboard/travels/history", key: "history", icon: History },
  { href: "/dashboard/travels/notifications", key: "notifications", icon: BellRing },
  { href: "/dashboard/travels/support", key: "support", icon: LifeBuoy },
] as const;

/** The Kalai Travels section menu. A booking's own pages count as "My bookings". */
export function TravelNav() {
  const t = useTranslations("travel.nav");
  const pathname = usePathname();
  const list = useRef<HTMLUListElement>(null);
  const exact = items.some((item) => item.href === pathname);
  const currentHref = exact ? pathname
    : pathname.endsWith("/track") ? "/dashboard/travels/track"
    : pathname.startsWith("/dashboard/travels/") ? "/dashboard/travels/bookings" : pathname;

  // On narrow screens the menu scrolls sideways; keep the current section in view.
  useEffect(() => {
    const current = list.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (current && list.current) list.current.scrollTo({ left: current.offsetLeft - 16 });
  }, [pathname]);

  return (
    <nav aria-label={t("label")} className="print:hidden">
      <ul ref={list} data-lenis-prevent="" className="flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {items.map(({ href, key, icon: Icon }) => {
          const current = href === currentHref;
          return (
            <li key={href} className="shrink-0">
              <SiteLink
                href={href}
                aria-current={current ? "page" : undefined}
                className={`relative flex min-h-12 items-center gap-2 px-3.5 text-[0.95rem] whitespace-nowrap transition-colors ${
                  current ? "font-medium text-white" : "text-muted hover:text-white"
                }`}
              >
                <Icon aria-hidden="true" className={`size-4 ${current ? "text-cyan" : ""}`} />
                {t(key)}
                <span aria-hidden="true" className={`absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-linear-to-r from-violet to-cyan transition-opacity ${current ? "opacity-100" : "opacity-0"}`} />
              </SiteLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
