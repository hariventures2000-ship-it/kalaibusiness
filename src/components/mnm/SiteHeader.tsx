"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { BASE_PATH, company, nav } from "@/lib/mnm/content";
import type { ConstructionPerson } from "@/lib/mnm/person";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Socials } from "./Socials";

export function SiteHeader({ person }: { person: ConstructionPerson | null }) {
  const pathname = usePathname();
  // Signed in: Kalai Business opens the dashboard straight away. Otherwise the home page.
  const links = nav.map((item) => (item.href === "/" ? { ...item, href: person ? "/dashboard" : "/" } : item));
  const account = person
    ? { href: "/dashboard", label: person.name.split(" ")[0] || "My account", title: `Signed in as ${person.name}. Open my dashboard` }
    : { href: `/login?next=${encodeURIComponent(pathname)}`, label: "Sign in", title: "Sign in to your Kalai account" };
  const menu = useRef<HTMLDialogElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(false);
  const close = () => menu.current?.close();
  const current = (href: string) => (pathname === href ? "page" : undefined);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lastY = window.scrollY;
    let raf = 0;

    const update = () => {
      raf = 0;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (progressRef.current) {
        const p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
        progressRef.current.style.transform = `scaleX(${p})`;
      }
      if (!reduced) {
        if (y < 100 || y < lastY - 4) setHidden(false);
        else if (y > lastY + 8) setHidden(true);
      }
      lastY = y;
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [pathname]);

  return (
    <>
      <div ref={progressRef} className="mnm-progress" aria-hidden="true" />
      <header className={`mnm-header${hidden ? " mnm-header--hidden" : ""}`}>
        <Link href={BASE_PATH} className="mnm-logo" aria-label="KALAI CONSTRUCTION home">
          <Image src="/mnm/kalai-construction-emblem-dark.png" alt="" width={305} height={196} loading="eager" />
          <span className="mnm-brand-text">
            <strong>{company.name}</strong>
            <span>{company.tagline}</span>
          </span>
        </Link>
        <nav className="mnm-links" aria-label="Main">
          {links.map((item) => (
            <Link key={item.href} href={item.href} aria-current={current(item.href)}>
              {item.label}
            </Link>
          ))}
        </nav>
        <Link href={account.href} className="mnm-account" title={account.title} data-signed-in={person ? "" : undefined}>
          <span className="mnm-account-badge" aria-hidden="true">
            {person ? (person.name.trim()[0] ?? "K").toUpperCase() : <Icon name="user" size={18} />}
          </span>
          <span className="mnm-account-label">{account.label}</span>
        </Link>
        <div className="mnm-quote">
          <Button href={`${BASE_PATH}/contact`}>Get a Quote</Button>
        </div>
        <button type="button" className="mnm-menu-open" aria-label="Open menu" onClick={() => menu.current?.showModal()}>
          <Icon name="menu" size={26} />
        </button>
        <dialog ref={menu} className="mnm-menu" aria-label="Menu">
          <button type="button" className="mnm-menu-close" aria-label="Close menu" onClick={close}>
            <Icon name="close" size={24} />
          </button>
          <nav className="mnm-menu-links" aria-label="Mobile">
            {links.map((item, index) => (
              <Link key={item.href} href={item.href} aria-current={current(item.href)} onClick={close} style={{ "--i": index } as React.CSSProperties}>
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="mnm-menu-foot">
            <Link href={account.href} onClick={close}>{person ? `Signed in as ${person.name} · My dashboard` : "Sign in"}</Link>
            <Button href={company.whatsappHref}>Chat on WhatsApp</Button>
            <a href={company.phoneHref}>{company.phone}</a>
            <a href={`mailto:${company.email}`}>{company.email}</a>
            <Socials />
          </div>
        </dialog>
      </header>
    </>
  );
}
