"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useLenis } from "lenis/react";
import { ArrowRight, Menu, UserRound, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { businesses } from "@/data/businesses";
import { navItems } from "@/data/navigation";
import { usePathname } from "@/i18n/navigation";
import { useActiveScene } from "@/lib/use-active-scene";
import { LanguageSwitch } from "./LanguageSwitch";
import { ThemeToggle } from "./ThemeToggle";
import { buttonClass } from "./ui/Button";
import { Logo, LogoMark } from "./ui/Logo";
import { SiteLink } from "./ui/SiteLink";

/** The header docks below this many pixels of scrolling and undocks above the lower one, so it never flickers. */
const DOCK_AT = 72;
const UNDOCK_AT = 16;

/**
 * Floating header. At the top of the homepage the menu spreads evenly across one row.
 * Once you scroll, the same items glide sideways, still evenly spaced across each half, and the
 * KALAI AGENCY name is drawn in from its first letter to the last in the exact centre.
 * Everything moves horizontally only. Phones and tablets get a compact bar and a menu panel.
 */
export function Navbar({ isSignedIn }: { isSignedIn: boolean }) {
  const t = useTranslations("navigation");
  const common = useTranslations("common");
  const pathname = usePathname();
  const isConstruction = pathname.startsWith("/businesses/kalai-construction") || pathname.startsWith("/businesses/kalai-eco-plates");
  const isHome = pathname === "/";
  const scene = useActiveScene();
  const lenis = useLenis();
  const [open, setOpen] = useState(false);
  const [scrolledDown, setScrolledDown] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const brandRef = useRef<HTMLSpanElement>(null);
  const [columns, setColumns] = useState<CSSProperties>({});
  const close = () => setOpen(false);
  const docked = !isHome || scrolledDown;

  const active = isHome ? scene : pathname.startsWith("/businesses") ? "businesses" : pathname.slice(1);
  const account = isSignedIn
    ? { href: "/dashboard", label: common("myAccount") }
    : { href: "/login", label: common("signIn") };

  useEffect(() => {
    const update = () => setScrolledDown((was) => (was ? window.scrollY > UNDOCK_AT : window.scrollY > DOCK_AT));
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  // Lets the hero hide its own large logo while this one is showing, so there is only ever one.
  useEffect(() => {
    document.documentElement.toggleAttribute("data-nav-docked", docked);
  }, [docked]);
  useEffect(() => () => document.documentElement.removeAttribute("data-nav-docked"), []);

  // Sizes the two sides so that, before docking, every gap between items is the same width.
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const measure = () => {
      const width = (side: string) =>
        [...bar.querySelectorAll<HTMLElement>(`[data-side="${side}"] [data-item]`)].reduce((sum, item) => sum + item.offsetWidth, 0);
      const groups = bar.querySelectorAll(`[data-side] [data-item]`).length;
      const [left, right] = [width("left"), width("right")];
      const leftCount = bar.querySelectorAll(`[data-side="left"] [data-item]`).length;
      const free = Math.max(0, (bar.clientWidth - left - right) / groups);
      const leftShare = left + free * leftCount;
      const rightShare = right + free * (groups - leftCount);
      const total = leftShare + rightShare || 1;
      setColumns({
        "--left": `${((leftShare / total) * 2).toFixed(4)}fr`,
        "--right": `${((rightShare / total) * 2).toFixed(4)}fr`,
        "--brand": `${(brandRef.current?.offsetWidth ?? 0) + 32}px`,
      } as CSSProperties);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    void document.fonts.ready.then(measure);
    return () => observer.disconnect();
  }, [t]);

  // While the menu is open the page behind it stays still and out of reach.
  useEffect(() => {
    if (!open) return;
    const page = document.getElementById("page");
    const wide = window.matchMedia("(min-width: 64rem)");
    const closeWhenWide = () => wide.matches && setOpen(false);
    lenis?.stop();
    document.documentElement.style.overflow = "hidden";
    page?.setAttribute("inert", "");
    wide.addEventListener("change", closeWhenWide);
    return () => {
      lenis?.start();
      document.documentElement.style.overflow = "";
      page?.removeAttribute("inert");
      wide.removeEventListener("change", closeWhenWide);
    };
  }, [open, lenis]);

  function handleKeys(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === "Escape") {
      close();
      toggleRef.current?.focus();
    }
    if (event.key === "Tab") {
      const items = headerRef.current?.querySelectorAll<HTMLElement>("a[href], button");
      const focusable = [...(items ?? [])].filter((item) => item.offsetParent !== null);
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  }

  // Every item takes an equal share of its side's spare width, so the gaps stay even before and after docking.
  const slot = "flex shrink-0 grow justify-center";

  const menu = (items: readonly (typeof navItems)[number][]) =>
    items.map(({ href, label, section }) => {
      const isActive = section === active;
      return (
        <li key={href} className={slot}>
          <SiteLink
            href={href}
            data-item=""
            aria-current={isActive ? (pathname === href ? "page" : "true") : undefined}
            className={`group relative inline-flex min-h-11 items-center rounded-full px-1.5 text-[0.84rem] whitespace-nowrap transition-colors xl:px-3 xl:text-[0.92rem] xl:lang-ta:px-2 lang-ta:text-[0.74rem] xl:lang-ta:text-[0.8rem] ${
              isActive ? "text-fg" : "text-muted hover:text-fg"
            }`}
          >
            {t(label)}
            <span
              aria-hidden="true"
              className={`absolute inset-x-1.5 bottom-1.5 h-0.5 origin-left rounded-full bg-linear-to-r from-violet to-cyan transition-transform duration-500 ease-out-soft xl:inset-x-3 ${
                isActive ? "scale-x-100" : "scale-x-0 group-hover:scale-x-40"
              }`}
            />
          </SiteLink>
        </li>
      );
    });

  const brand = (
    <SiteLink href="/" onClick={close} aria-label={common("home")} className="block rounded-full">
      <Logo />
    </SiteLink>
  );

  // The account area and the standalone Construction and Eco Plates sites have their own header and menu.
  if (pathname.startsWith("/dashboard") || isConstruction) return null;

  return (
    <header ref={headerRef} onKeyDown={handleKeys} className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5 sm:pt-4 print:hidden">
      <div
        className={`glass relative z-10 mx-auto max-w-[86rem] rounded-full px-2 py-2 text-fg transition-[background-color,box-shadow] duration-[1100ms] ease-out-soft xl:px-3 ${
          docked || open ? "!bg-navy/80 shadow-[0_18px_50px_-20px_rgb(3_5_20/0.9)]" : "!bg-navy/35"
        }`}
      >
        {/* Wide screens: one straight row. */}
        <nav
          ref={barRef}
          aria-label={t("main")}
          style={columns}
          className={`hidden items-center transition-[grid-template-columns] duration-[1100ms] ease-in-out-soft motion-reduce:transition-none lg:grid ${
            docked ? "grid-cols-[1fr_var(--brand,14rem)_1fr]" : "grid-cols-[var(--left,3fr)_0px_var(--right,5fr)]"
          }`}
        >
          <ul data-side="left" className="flex min-w-0 items-center justify-end">{menu(navItems.slice(0, 3))}</ul>

          <div className="flex justify-center overflow-hidden">
            <span
              ref={brandRef}
              data-brand=""
              aria-hidden={!docked}
              inert={!docked}
              // Docking: the name is revealed from "K" onwards while it glides right into the centre.
              className={`shrink-0 px-2 transition-[opacity,translate,clip-path] ease-out-soft motion-reduce:transition-none ${
                docked
                  ? "translate-x-0 opacity-100 delay-300 duration-[1200ms] [clip-path:inset(0_0_0_0)]"
                  : "pointer-events-none -translate-x-10 opacity-0 duration-500 [clip-path:inset(0_100%_0_0)]"
              }`}
            >
              <SiteLink href="/" aria-label={common("home")} className="flex items-center gap-2.5 rounded-full">
                <LogoMark className="size-9" />
                {/* Small laptops keep just the mark, so the menu still fits on one line. */}
                <span className="display hidden text-[0.95rem] whitespace-nowrap tracking-normal min-[73.75rem]:inline">KALAI AGENCY</span>
              </SiteLink>
            </span>
          </div>

          <div data-side="right" className="flex min-w-0 items-center justify-start">
            {/* Three items, so it takes three shares of the spare width. */}
            <ul className="flex shrink-0 grow-3 items-center">
              {menu(navItems.slice(3))}
            </ul>
            <div className={slot}>
              <div data-item="" className="flex items-center gap-1 px-1">
                <ThemeToggle />
                <LanguageSwitch compact />
              </div>
            </div>
            <div className={slot}>
              <SiteLink
                href={account.href}
                data-item=""
                className={buttonClass("primary", "!min-h-10 !px-3 !py-2 !text-[0.84rem] xl:!px-4 xl:lang-ta:!px-3 whitespace-nowrap xl:!text-[0.92rem] lang-ta:!text-[0.74rem] xl:lang-ta:!text-[0.82rem]")}
              >
                {account.label}
              </SiteLink>
            </div>
          </div>
        </nav>

        {/* Phones and tablets: logo, language, and the menu button. */}
        <div className="flex items-center justify-between gap-2 lg:hidden">
          <div className="pl-2">{brand}</div>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            {/* Narrow phones switch language inside the menu instead. */}
            <div className="max-[26.5rem]:hidden">
              <LanguageSwitch compact />
            </div>
            <button
              ref={toggleRef}
              type="button"
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={open ? t("closeMenu") : t("openMenu")}
              onClick={() => setOpen((value) => !value)}
              className="relative grid size-11 place-items-center rounded-full bg-white/10"
            >
              <Menu aria-hidden="true" className={`absolute size-5 transition-opacity duration-200 ${open ? "opacity-0" : ""}`} />
              <X aria-hidden="true" className={`absolute size-5 transition-opacity duration-200 ${open ? "" : "opacity-0"}`} />
            </button>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <m.div
            key="menu"
            className="fixed inset-0 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <div aria-hidden="true" className="absolute inset-0 bg-ink/70 backdrop-blur-sm" onClick={close} />
            <m.nav
              id="mobile-menu"
              aria-label={t("mobile")}
              data-lenis-prevent=""
              initial={{ opacity: 0.6, y: -16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-x-3 top-[5.25rem] mx-auto max-h-[calc(100dvh-6.25rem)] max-w-[40rem] overflow-y-auto overscroll-contain rounded-3xl border border-white/15 bg-navy/95 p-5 sm:inset-x-5"
            >
              <LanguageSwitch onSwitch={close} />
              <ul className="mt-2">
                {navItems.map((item, index) => (
                  <m.li
                    key={item.href}
                    initial={{ opacity: 0, x: -14 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.05 + index * 0.04, duration: 0.35 }}
                  >
                    <SiteLink
                      href={item.href}
                      onClick={close}
                      aria-current={item.section === active ? "true" : undefined}
                      className={`card-title flex min-h-13 items-center border-b border-white/10 text-xl ${
                        item.section === active ? "text-accent" : "text-fg"
                      }`}
                    >
                      {t(item.label)}
                    </SiteLink>
                  </m.li>
                ))}
              </ul>
              <ul className="mt-4 grid gap-1">
                {businesses.map(({ slug, href, name, icon: Icon, accent }) => (
                  <li key={slug}>
                    <SiteLink href={href} onClick={close} className="flex min-h-11 items-center gap-3 text-[#d5d8ea]">
                      <Icon aria-hidden="true" className="size-5" style={{ color: accent }} />
                      {name}
                    </SiteLink>
                  </li>
                ))}
              </ul>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <SiteLink href={account.href} onClick={close} className={buttonClass("primary")}>
                  <UserRound aria-hidden="true" className="size-4" /> {account.label}
                </SiteLink>
                <SiteLink href="/contact" onClick={close} className={buttonClass("glass")}>
                  {common("getInTouch")} <ArrowRight aria-hidden="true" className="size-4" />
                </SiteLink>
              </div>
            </m.nav>
          </m.div>
        )}
      </AnimatePresence>
    </header>
  );
}
