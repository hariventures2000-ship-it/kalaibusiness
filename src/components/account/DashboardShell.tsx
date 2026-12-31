"use client";

import {
  Bell, BookMarked, ChevronsLeft, ChevronsRight, Compass, ExternalLink, HardHat, House, LayoutDashboard, Leaf, LifeBuoy,
  LogOut, Menu, Settings, ShieldCheck, UserRound, X,
} from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { signOut } from "@/actions/auth";
import { usePathname } from "@/i18n/navigation";
import { LanguageSwitch } from "../LanguageSwitch";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LogoMark } from "../ui/Logo";
import { SiteLink } from "../ui/SiteLink";

export interface ShellPerson {
  name: string;
  email: string;
  photo: string | null;
  initials: string;
  /** Staff and drivers work in the admin site; this links there. */
  adminUrl: string | null;
}

const groups = [
  [
    { href: "/dashboard", key: "overview", icon: LayoutDashboard },
    { href: "/dashboard/bookings", key: "bookings", icon: BookMarked },
  ],
  [
    { href: "/dashboard/travels", key: "travels", icon: Compass },
    { href: "/dashboard/eco-plates", key: "eco", icon: Leaf },
    { href: "/businesses/kalai-construction", key: "construction", icon: HardHat },
  ],
  [
    { href: "/dashboard/notifications", key: "notifications", icon: Bell },
    { href: "/dashboard/profile", key: "profile", icon: UserRound },
    { href: "/dashboard/settings", key: "settings", icon: Settings },
    { href: "/dashboard/help", key: "help", icon: LifeBuoy },
  ],
] as const;

const COLLAPSED = "kalai-sidebar-collapsed";

function Avatar({ person, size = "size-9" }: { person: ShellPerson; size?: string }) {
  return person.photo ? (
    <Image src={person.photo} alt="" width={72} height={72} unoptimized referrerPolicy="no-referrer" className={`${size} shrink-0 rounded-full object-cover`} />
  ) : (
    <span aria-hidden="true" className={`${size} grid shrink-0 place-items-center rounded-full bg-violet-deep font-semibold`}>{person.initials}</span>
  );
}

/** The account area's frame: a full-height menu on the left and a compact bar along the top. */
export function DashboardShell({ person, unread, children }: { person: ShellPerson; unread: number; children: ReactNode }) {
  const t = useTranslations("dashboard");
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const drawerButton = useRef<HTMLButtonElement>(null);

  // Only how the menu looks is remembered here. Nothing about the account is.
  useEffect(() => {
    const saved = window.localStorage.getItem(COLLAPSED) === "1";
    if (saved) queueMicrotask(() => setCollapsed(true));
  }, []);
  useEffect(() => {
    queueMicrotask(() => setDrawer(false));
  }, [pathname]);
  useEffect(() => {
    if (!drawer) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setDrawer(false);
      drawerButton.current?.focus();
    };
    document.addEventListener("keydown", close);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", close);
      document.documentElement.style.overflow = "";
    };
  }, [drawer]);

  function toggle() {
    setCollapsed((value) => {
      window.localStorage.setItem(COLLAPSED, value ? "0" : "1");
      return !value;
    });
  }

  const isCurrent = (href: string) => (href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  const links = (compact: boolean) => (
    <>
      {groups.map((group, index) => (
        <ul key={index} className={`grid gap-1 ${index ? "mt-3 border-t border-line pt-3" : ""}`}>
          {group.map(({ href, key, icon: Icon }) => {
            const current = isCurrent(href);
            return (
              <li key={href}>
                <SiteLink
                  href={href}
                  aria-current={current ? "page" : undefined}
                  title={compact ? t(`nav.${key}`) : undefined}
                  className={`group relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.95rem] transition-colors duration-200 ${
                    current ? "bg-white/10 font-medium text-fg" : "text-[#b7bcd6] hover:bg-white/6 hover:text-fg"
                  } ${compact ? "justify-center" : ""}`}
                >
                  <span aria-hidden="true" className={`absolute inset-y-2 left-0 w-[3px] rounded-full bg-linear-to-b from-violet to-cyan transition-opacity ${current ? "opacity-100" : "opacity-0"}`} />
                  <Icon aria-hidden="true" className={`size-5 shrink-0 ${current ? "text-cyan" : ""}`} />
                  <span className={compact ? "sr-only" : "min-w-0 truncate"}>{t(`nav.${key}`)}</span>
                  {key === "notifications" && unread > 0 && (
                    <span className={`grid h-5 min-w-5 place-items-center rounded-full bg-cyan px-1.5 text-xs font-semibold text-ink ${compact ? "absolute top-1 right-1" : "ml-auto"}`}>
                      <span className="sr-only">{t("unreadCount", { count: unread })}</span>
                      <span aria-hidden="true">{unread > 99 ? "99+" : unread}</span>
                    </span>
                  )}
                </SiteLink>
              </li>
            );
          })}
        </ul>
      ))}
      <form action={signOut} className="mt-3 border-t border-line pt-3">
        <button
          type="submit"
          title={compact ? t("signOut") : undefined}
          className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-[0.95rem] text-[#b7bcd6] transition-colors hover:bg-[#ff6b7a]/10 hover:text-[#ffb3bb] ${compact ? "justify-center" : ""}`}
        >
          <LogOut aria-hidden="true" className="size-5 shrink-0" />
          <span className={compact ? "sr-only" : ""}>{t("signOut")}</span>
        </button>
      </form>
    </>
  );

  return (
    <div className={`dashboard-shell relative min-h-svh lg:grid lg:transition-[grid-template-columns] lg:duration-300 ${collapsed ? "lg:grid-cols-[4.75rem_minmax(0,1fr)]" : "lg:grid-cols-[16.5rem_minmax(0,1fr)]"} print:block`}>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden print:hidden">
        <div className="absolute -top-72 right-[-14%] size-[56rem] rounded-full bg-[radial-gradient(circle,rgb(139_92_246/0.16),transparent_62%)]" />
        <div className="absolute bottom-[-30rem] left-[10%] size-[50rem] rounded-full bg-[radial-gradient(circle,rgb(56_217_248/0.08),transparent_60%)]" />
        {/* Glows behind the glass menu, so the frosting shows. */}
        <div className="absolute top-[-6rem] left-[-8rem] size-[30rem] rounded-full bg-[radial-gradient(circle,rgb(139_92_246/0.45),transparent_65%)]" />
        <div className="absolute bottom-[-4rem] left-[-6rem] size-[26rem] rounded-full bg-[radial-gradient(circle,rgb(56_217_248/0.28),transparent_65%)]" />
      </div>

      {/* Wide screens: the menu runs the full height of the window on the left. */}
      <aside className="glass-sidebar sticky top-0 z-30 hidden h-svh flex-col lg:flex print:hidden">
        <div className={`flex h-16 shrink-0 items-center border-b border-line ${collapsed ? "justify-center px-2" : "px-5"}`}>
          <SiteLink href="/dashboard" aria-label={`Kalai Agency, ${t("nav.overview")}`} className="flex items-center gap-2.5 rounded-lg">
            <LogoMark className="size-8" />
            {!collapsed && <span className="display text-[0.92rem] whitespace-nowrap tracking-normal">KALAI AGENCY</span>}
          </SiteLink>
        </div>
        <nav aria-label={t("nav.label")} data-lenis-prevent="" className={`min-h-0 flex-1 overflow-y-auto py-4 ${collapsed ? "px-2" : "px-3"}`}>
          {links(collapsed)}
        </nav>
        <div className={`shrink-0 border-t border-line p-3 ${collapsed ? "grid justify-center" : ""}`}>
          <button
            type="button"
            onClick={toggle}
            aria-expanded={!collapsed}
            className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-sm text-muted transition-colors hover:bg-white/6 hover:text-fg ${collapsed ? "justify-center" : ""}`}
          >
            {collapsed ? <ChevronsRight aria-hidden="true" className="size-5" /> : <ChevronsLeft aria-hidden="true" className="size-5" />}
            <span className={collapsed ? "sr-only" : ""}>{t(collapsed ? "nav.expand" : "nav.collapse")}</span>
          </button>
        </div>
      </aside>

      <div className="relative min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-ink/80 px-4 backdrop-blur-xl sm:px-6 lg:px-8 print:hidden">
          <button
            ref={drawerButton}
            type="button"
            onClick={() => setDrawer(true)}
            aria-expanded={drawer}
            aria-controls="dashboard-drawer"
            aria-label={t("nav.open")}
            className="grid size-11 place-items-center rounded-xl bg-white/8 lg:hidden"
          >
            <Menu aria-hidden="true" className="size-5" />
          </button>
          <SiteLink href="/dashboard" aria-label={`Kalai Agency, ${t("nav.overview")}`} className="flex items-center gap-2 lg:hidden">
            <LogoMark className="size-8" />
            <span className="display hidden text-[0.9rem] tracking-normal min-[25rem]:inline">KALAI AGENCY</span>
          </SiteLink>
          <SiteLink href="/" className="hidden items-center gap-2 rounded-lg text-sm text-muted transition-colors hover:text-fg lg:flex">
            <House aria-hidden="true" className="size-4" /> {t("nav.backToSite")}
          </SiteLink>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            <div className="hidden sm:block">
              <LanguageSwitch compact />
            </div>
            <SiteLink
              href="/dashboard/notifications"
              aria-label={unread ? `${t("nav.notifications")}, ${t("unreadCount", { count: unread })}` : t("nav.notifications")}
              className="relative grid size-11 place-items-center rounded-xl text-[#c8cce2] transition-colors hover:bg-white/8 hover:text-fg"
            >
              <Bell aria-hidden="true" className="size-5" />
              {unread > 0 && (
                <span aria-hidden="true" className="absolute top-1.5 right-1.5 grid h-[1.15rem] min-w-[1.15rem] place-items-center rounded-full bg-cyan px-1 text-[0.68rem] font-bold text-ink">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </SiteLink>
            <AccountMenu person={person} />
          </div>
        </header>

        <div className="relative mx-auto w-full max-w-[96rem] px-4 pt-6 pb-16 sm:px-6 lg:px-8 lg:pt-8 print:p-0">{children}</div>
      </div>

      {/* Phones and tablets: the same menu slides in from the left. */}
      <AnimatePresence>
        {drawer && (
          <m.div key="drawer" className="fixed inset-0 z-[60] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <div aria-hidden="true" className="absolute inset-0 bg-ink/75 backdrop-blur-sm" onClick={() => setDrawer(false)} />
            <m.div
              id="dashboard-drawer"
              role="dialog"
              aria-modal="true"
              aria-label={t("nav.label")}
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="glass-sidebar absolute inset-y-0 left-0 flex w-[min(19rem,86vw)] flex-col"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
                <span className="flex items-center gap-2.5"><LogoMark className="size-8" /><span className="display text-[0.9rem] tracking-normal">KALAI AGENCY</span></span>
                <button type="button" autoFocus onClick={() => { setDrawer(false); drawerButton.current?.focus(); }} aria-label={t("nav.close")} className="grid size-11 place-items-center rounded-xl bg-white/8">
                  <X aria-hidden="true" className="size-5" />
                </button>
              </div>
              <nav aria-label={t("nav.label")} data-lenis-prevent="" className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
                {links(false)}
              </nav>
              <div className="grid gap-3 border-t border-line p-4">
                <LanguageSwitch />
                <SiteLink href="/" className="flex items-center gap-2 text-sm text-muted hover:text-fg">
                  <House aria-hidden="true" className="size-4" /> {t("nav.backToSite")}
                </SiteLink>
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AccountMenu({ person }: { person: ShellPerson }) {
  const t = useTranslations("dashboard");
  const [open, setOpen] = useState(false);
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    queueMicrotask(() => setOpen(false));
  }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const item = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-[0.95rem] text-[#d5d8ea] transition-colors hover:bg-white/8 hover:text-fg";
  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 items-center gap-2.5 rounded-xl py-1 pr-2 pl-1 transition-colors hover:bg-white/8"
      >
        <Avatar person={person} />
        <span className="hidden max-w-[11rem] truncate text-sm font-medium md:block">{person.name || person.email}</span>
        <span className="sr-only">{t("nav.accountMenu")}</span>
      </button>
      {open && (
        <div id={id} className="absolute top-[calc(100%+0.5rem)] right-0 z-50 w-[min(17rem,calc(100vw-2rem))] rounded-2xl border border-line bg-navy p-2 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)]">
          <div className="flex items-center gap-3 border-b border-line px-2 pt-1 pb-3">
            <Avatar person={person} size="size-11" />
            <div className="min-w-0">
              <p className="truncate font-semibold">{person.name}</p>
              <p className="truncate text-sm text-muted">{person.email}</p>
            </div>
          </div>
          <ul className="grid gap-0.5 py-2">
            <li><SiteLink href="/dashboard/profile" className={item}><UserRound aria-hidden="true" className="size-4" /> {t("nav.profile")}</SiteLink></li>
            <li><SiteLink href="/dashboard/settings" className={item}><Settings aria-hidden="true" className="size-4" /> {t("nav.settings")}</SiteLink></li>
            <li><SiteLink href="/" className={item}><House aria-hidden="true" className="size-4" /> {t("nav.backToSite")}</SiteLink></li>
            {person.adminUrl && (
              <li>
                <a href={person.adminUrl} className={item}>
                  <ShieldCheck aria-hidden="true" className="size-4" /> {t("nav.ownerPortal")} <ExternalLink aria-hidden="true" className="ml-auto size-3.5" />
                </a>
              </li>
            )}
          </ul>
          <form action={signOut} className="border-t border-line pt-2">
            <button type="submit" className={`${item} hover:!bg-[#ff6b7a]/10 hover:!text-[#ffb3bb]`}>
              <LogOut aria-hidden="true" className="size-4" /> {t("signOut")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
