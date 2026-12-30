"use client";

import {
  Bell, Building2, CalendarClock, FileText, History, Inbox, LayoutDashboard, LifeBuoy, Menu, Navigation, UserRound, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { CreatedBy } from "./CreatedBy";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

const icons: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard, assignments: Inbox, upcoming: CalendarClock, active: Navigation, history: History,
  notifications: Bell, documents: FileText, profile: UserRound, help: LifeBuoy,
};

interface SidebarProps {
  items: { key: string; href: string; label: string; badge?: number }[];
  brand: ReactNode;
  footer: ReactNode;
  labels: { open: string; close: string; menu: string; unread: string; createdBy: string };
}

export function Sidebar({ items, brand, footer, labels }: SidebarProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-ink/90 px-4 py-2.5 backdrop-blur lg:hidden">
        {brand}
        <button type="button" onClick={() => setOpen(true)} aria-label={labels.open} aria-expanded={open} className="grid size-11 place-items-center rounded-full bg-white/8">
          <Menu aria-hidden="true" className="size-5" />
        </button>
      </header>
      {open && <div aria-hidden="true" onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-ink/75 lg:hidden" />}
      <aside
        className={`z-50 flex flex-col border-r border-line bg-navy max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:w-[min(18rem,86vw)] max-lg:transition-[translate,visibility] max-lg:duration-300 lg:sticky lg:top-0 lg:h-dvh ${
          open ? "" : "max-lg:invisible max-lg:-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between p-4">
          {brand}
          <button type="button" onClick={() => setOpen(false)} aria-label={labels.close} className="grid size-11 place-items-center rounded-full bg-white/8 lg:hidden">
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <nav aria-label={labels.menu} className="grow overflow-y-auto px-3 pb-3">
          <ul className="grid gap-0.5">
            {items.map(({ key, href, label, badge = 0 }) => {
              const Icon = icons[key] ?? Building2;
              const isCurrent = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={key}>
                  <Link
                    href={href}
                    onClick={() => setOpen(false)}
                    aria-current={isCurrent ? "page" : undefined}
                    className={`flex min-h-10 items-center gap-3 rounded-xl px-3 py-1.5 text-[0.95rem] lang-ta:text-[0.87rem] ${isCurrent ? "bg-violet-deep font-medium text-white" : "text-muted hover:bg-white/7 hover:text-white"}`}
                  >
                    <Icon aria-hidden="true" className="size-[1.15rem] shrink-0" /> <span className="min-w-0 flex-1">{label}</span>
                    {badge > 0 && <span className="rounded-full bg-cyan px-2 text-xs font-semibold text-ink">{badge > 99 ? "99+" : badge}<span className="sr-only"> {labels.unread}</span></span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="grid gap-3 border-t border-line p-4">{footer}<CreatedBy label={labels.createdBy} className="text-muted" /></div>
      </aside>
    </>
  );
}
