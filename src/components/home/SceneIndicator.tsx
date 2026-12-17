"use client";

import { ArrowRight } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { scenes } from "@/data/navigation";
import { useActiveScene } from "@/lib/use-active-scene";
import { SiteLink } from "../ui/SiteLink";

/** Bottom-centre guide showing the current scene and the next one. */
export function SceneIndicator() {
  const t = useTranslations("navigation");
  const active = useActiveScene();
  const [pastHero, setPastHero] = useState(false);
  const [atFooter, setAtFooter] = useState(false);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const onScroll = () => setPastHero(window.scrollY > window.innerHeight * 0.3);
    const onFocus = (event: FocusEvent) =>
      setTyping(event.type === "focusin" && event.target instanceof Element && event.target.matches("input, textarea, select"));
    const footer = document.querySelector("footer");
    const observer = new IntersectionObserver(([entry]) => setAtFooter(entry.isIntersecting));
    if (footer) observer.observe(footer);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onFocus);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onFocus);
    };
  }, []);

  const index = scenes.findIndex(({ id }) => id === active);
  const next = scenes[index + 1];
  // Small screens have no spare room beside the form, the map and the closing buttons, so it steps aside there.
  const stepAside = active === "contact" || active === "location" || active === "together";

  return (
    <AnimatePresence>
      {pastHero && !atFooter && !typing && (
        <m.nav
          aria-label={t("sections")}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className={`pointer-events-none fixed inset-x-0 bottom-3 z-40 flex justify-center px-3 sm:bottom-5 ${stepAside ? "max-lg:hidden" : ""}`}
        >
          <div className="pointer-events-auto flex flex-col items-center rounded-2xl border border-white/20 bg-navy/85 px-3 py-1 lg:flex-row lg:gap-3 lg:rounded-full lg:px-5 text-white shadow-[0_18px_40px_-18px_#000] backdrop-blur-xl">
            {active !== "contact" && active !== "location" && (
              <div className="flex h-7 items-center gap-2.5 text-[0.8rem] whitespace-nowrap sm:text-sm lg:h-9">
                <AnimatePresence mode="wait" initial={false}>
                  <m.span
                    key={active}
                    initial={{ opacity: 0, x: 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -14 }}
                    transition={{ duration: 0.2 }}
                    className="flex items-center gap-2.5"
                  >
                    <span className="font-semibold text-cyan">{t(scenes[index].label)}</span>
                    {next && (
                      <>
                        <ArrowRight aria-hidden="true" className="size-3.5 text-white/60" />
                        <SiteLink href={`/#${next.id}`} aria-label={t("next", { section: t(next.label) })} className="py-1.5 text-white/85 hover:text-white">
                          {t(next.label)}
                        </SiteLink>
                      </>
                    )}
                  </m.span>
                </AnimatePresence>
              </div>
            )}
            <ul className="flex">
              {scenes.map(({ id, label }, dot) => (
                <li key={id}>
                  <SiteLink
                    href={id === "home" ? "/" : `/#${id}`}
                    aria-label={t("goTo", { section: t(label) })}
                    aria-current={id === active ? "true" : undefined}
                    className="group grid h-6 min-w-6 place-items-center px-1"
                  >
                    <span
                      className={`block h-1.5 rounded-full transition-all duration-500 ease-out-soft ${
                        id === active ? "w-6 bg-cyan" : dot < index ? "w-1.5 bg-violet" : "w-1.5 bg-white/40 group-hover:bg-white"
                      }`}
                    />
                  </SiteLink>
                </li>
              ))}
            </ul>
          </div>
        </m.nav>
      )}
    </AnimatePresence>
  );
}
