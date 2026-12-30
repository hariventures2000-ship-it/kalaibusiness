"use client";

import {
  Activity, BadgeCheck, BarChart3, Bell, Boxes, Building2, CarFront, ClipboardList, Globe, LayoutDashboard, Menu, PanelLeftClose, PanelLeftOpen,
  Plug, Radar, Settings, ShieldCheck, ShoppingBag, Star, Tags, UserRound, Users, Wallet, Wrench, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { CreatedBy } from "./CreatedBy";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

const icons: Record<string, LucideIcon> = {
  overview: LayoutDashboard, businesses: Building2, customers: Users, bookings: ClipboardList, drivers: BadgeCheck, vehicles: CarFront,
  eco: ShoppingBag, products: Boxes, services: Wrench, finance: Wallet, pricing: Tags, reports: BarChart3, notifications: Bell, reviews: Star, website: Globe,
  live: Radar, security: ShieldCheck, activity: Activity, integrations: Plug, settings: Settings, account: UserRound,
};

export interface MenuItem { key: string; href: string; label: string; badge?: number; also?: string }

interface ShellProps {
  items: MenuItem[];
  brand: ReactNode;
  /** Business switcher, notifications and profile, shown in the header. */
  tools: ReactNode;
  /** Sign out, at the end of the menu. */
  footer: ReactNode;
  startCollapsed: boolean;
  labels: { open: string; close: string; menu: string; unread: string; collapse: string; expand: string; createdBy: string };
  children: ReactNode;
}

/** The frame around every page: menu, header, and the page itself. Holds no permissions. */
export function Shell({ items, brand, tools, footer, startCollapsed, labels, children }: ShellProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(startCollapsed);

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

  const toggle = () => {
    // Only the menu's width, so the page opens the same way next time.
    document.cookie = `kalai-menu=${collapsed ? "open" : "small"}; path=/; max-age=31536000; samesite=lax`;
    setCollapsed(!collapsed);
  };
  const isOn = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className={`lg:grid ${collapsed ? "lg:grid-cols-[4.75rem_minmax(0,1fr)]" : "lg:grid-cols-[17rem_minmax(0,1fr)]"}`}>
      {open && <div aria-hidden="true" onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-ink/75 lg:hidden" />}
      <aside
        className={`z-50 flex flex-col border-r border-line bg-navy max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:w-[min(19rem,88vw)] max-lg:transition-[translate,visibility] max-lg:duration-300 lg:sticky lg:top-0 lg:h-dvh ${
          open ? "" : "max-lg:invisible max-lg:-translate-x-full"
        }`}
      >
        <div className={`flex items-center justify-between gap-2 p-4 ${collapsed ? "lg:justify-center lg:px-2" : ""}`}>
          <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>{brand}</div>
          <button type="button" onClick={() => setOpen(false)} aria-label={labels.close} className="icon-button lg:hidden"><X aria-hidden="true" className="size-5" /></button>
          <button type="button" onClick={toggle} aria-expanded={!collapsed} aria-label={collapsed ? labels.expand : labels.collapse} className="icon-button max-lg:hidden">
            {collapsed ? <PanelLeftOpen aria-hidden="true" className="size-5" /> : <PanelLeftClose aria-hidden="true" className="size-5" />}
          </button>
        </div>
        <nav aria-label={labels.menu} className="grow overflow-y-auto px-3 pb-3">
          <ul className="grid gap-0.5">
            {items.map(({ key, href, label, badge = 0, also }) => {
              const Icon = icons[key] ?? Building2;
              const isCurrent = href === "/" ? pathname === "/" : isOn(href) || Boolean(also && isOn(also));
              return (
                <li key={key}>
                  <Link
                    href={href}
                    onClick={() => setOpen(false)}
                    title={collapsed ? label : undefined}
                    aria-current={isCurrent ? "page" : undefined}
                    className={`relative flex min-h-10 items-center gap-3 rounded-xl px-3 py-1.5 text-[0.95rem] lang-ta:text-[0.87rem] ${collapsed ? "lg:justify-center lg:px-0" : ""} ${isCurrent ? "bg-violet-deep font-medium text-white" : "text-muted hover:bg-white/7 hover:text-white"}`}
                  >
                    <Icon aria-hidden="true" className="size-[1.15rem] shrink-0" />
                    <span className={`min-w-0 flex-1 ${collapsed ? "lg:sr-only" : ""}`}>{label}</span>
                    {badge > 0 && (
                      <span className={`rounded-full bg-cyan px-2 text-xs font-semibold text-ink ${collapsed ? "lg:absolute lg:top-0.5 lg:right-0.5 lg:px-1.5" : ""}`}>
                        {badge > 99 ? "99+" : badge}<span className="sr-only"> {labels.unread}</span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
            <li className={collapsed ? "lg:[&_button]:justify-center lg:[&_button]:px-0 lg:[&_span]:sr-only" : ""}>{footer}</li>
          </ul>
        </nav>
        <div className={`border-t border-line px-4 py-3 ${collapsed ? "lg:flex lg:justify-center lg:px-2" : ""}`}>
          <CreatedBy label={labels.createdBy} compact={collapsed} className="text-muted" />
        </div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-ink/92 px-3 py-2.5 backdrop-blur sm:gap-3 sm:px-8">
          <button type="button" onClick={() => setOpen(true)} aria-label={labels.open} aria-expanded={open} className="icon-button lg:hidden"><Menu aria-hidden="true" className="size-5" /></button>
          {tools}
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[86rem] min-w-0 px-4 py-6 outline-none sm:px-8 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
