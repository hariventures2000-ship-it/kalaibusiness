"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useLenis } from "lenis/react";
import { ArrowRight } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { businesses } from "@/data/businesses";
import { navItems } from "@/data/navigation";
import { buttonClass } from "./ui/Button";
import { Logo } from "./ui/Logo";
import { SiteLink } from "./ui/SiteLink";

/** Which nav item is current: the section on screen on the homepage, the route elsewhere. */
function useActiveSection(pathname: string) {
  const [visible, setVisible] = useState("home");

  useEffect(() => {
    if (pathname !== "/") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.find((item) => item.isIntersecting);
        if (entry) setVisible(entry.target.id);
      },
      { rootMargin: "-45% 0px -54% 0px" },
    );
    navItems.forEach(({ section }) => {
      const element = document.getElementById(section);
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, [pathname]);

  if (pathname === "/") return visible;
  if (pathname.startsWith("/businesses")) return "businesses";
  return pathname.slice(1);
}

export function Navbar() {
  const pathname = usePathname();
  const active = useActiveSection(pathname);
  const lenis = useLenis();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const close = () => setOpen(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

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

  return (
    <header ref={headerRef} onKeyDown={handleKeys} className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5 sm:pt-4">
      <div
        className={`glass relative z-10 mx-auto flex max-w-[80rem] items-center justify-between gap-4 rounded-full py-2 pr-2 pl-4 text-white transition-colors duration-500 sm:pl-5 ${
          scrolled || open ? "!bg-navy/75" : "!bg-navy/35"
        }`}
      >
        <SiteLink href="/" onClick={close} aria-label="Kalai Agency, home" className="relative rounded-full">
          <Logo />
        </SiteLink>

        <nav aria-label="Main" className="relative hidden items-center lg:flex">
          <ul className="flex items-center">
            {navItems.map((item) => {
              const isActive = item.section === active;
              return (
                <li key={item.href}>
                  <SiteLink
                    href={item.href}
                    aria-current={isActive ? (pathname === item.href ? "page" : "true") : undefined}
                    className={`group relative block rounded-full px-3 py-2.5 text-[0.94rem] whitespace-nowrap transition-colors xl:px-4 ${
                      isActive ? "text-white" : "text-[#bcc1da] hover:text-white"
                    }`}
                  >
                    {item.label}
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-3 bottom-1 h-0.5 origin-left rounded-full bg-linear-to-r from-violet to-cyan transition-transform duration-400 ease-out-soft xl:inset-x-4 ${
                        isActive ? "scale-x-100" : "scale-x-0 group-hover:scale-x-40"
                      }`}
                    />
                  </SiteLink>
                </li>
              );
            })}
          </ul>
          <SiteLink href="/contact" className={buttonClass("primary", "ml-3 !min-h-11 !px-5 !py-2 !text-[0.94rem] whitespace-nowrap")}>
            Get in Touch
          </SiteLink>
        </nav>

        <button
          ref={toggleRef}
          type="button"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
          className="relative grid size-11 place-items-center rounded-full bg-white/10 lg:hidden"
        >
          <span aria-hidden="true" className="relative block h-3.5 w-5">
            <span className={`absolute inset-x-0 top-0 h-0.5 rounded bg-white transition duration-300 ${open ? "translate-y-1.5 rotate-45" : ""}`} />
            <span className={`absolute inset-x-0 top-1.5 h-0.5 rounded bg-white transition duration-200 ${open ? "opacity-0" : ""}`} />
            <span className={`absolute inset-x-0 top-3 h-0.5 rounded bg-white transition duration-300 ${open ? "-translate-y-1.5 -rotate-45" : ""}`} />
          </span>
        </button>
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
              aria-label="Mobile"
              data-lenis-prevent=""
              initial={{ y: -28 }}
              animate={{ y: 0 }}
              exit={{ y: -20 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-x-3 top-[5.25rem] max-h-[calc(100dvh-6.25rem)] overflow-y-auto overscroll-contain rounded-3xl border border-white/15 bg-navy/95 p-5 sm:inset-x-5"
            >
              <ul>
                {navItems.map((item, index) => (
                  <m.li
                    key={item.href}
                    initial={{ opacity: 0, x: -18 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.06 + index * 0.045, duration: 0.4 }}
                  >
                    <SiteLink
                      href={item.href}
                      onClick={close}
                      aria-current={item.section === active ? "true" : undefined}
                      className={`card-title flex min-h-13 items-center justify-between border-b border-white/10 text-xl ${
                        item.section === active ? "text-cyan" : "text-white"
                      }`}
                    >
                      {item.label}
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
              <SiteLink href="/contact" onClick={close} className={buttonClass("primary", "mt-4 w-full")}>
                Get in Touch <ArrowRight aria-hidden="true" className="size-4" />
              </SiteLink>
            </m.nav>
          </m.div>
        )}
      </AnimatePresence>
    </header>
  );
}
