"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { BASE_PATH, company, nav } from "@/lib/mnm/content";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Socials } from "./Socials";

export function SiteHeader() {
  const pathname = usePathname();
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
          {nav.map((item) => (
            <Link key={item.href} href={item.href} aria-current={current(item.href)}>
              {item.label}
            </Link>
          ))}
        </nav>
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
            {nav.map((item, index) => (
              <Link key={item.href} href={item.href} aria-current={current(item.href)} onClick={close} style={{ "--i": index } as React.CSSProperties}>
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="mnm-menu-foot">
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
