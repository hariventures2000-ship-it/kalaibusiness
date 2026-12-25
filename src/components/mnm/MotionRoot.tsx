"use client";

import { useLenis } from "lenis/react";
import { useEffect } from "react";
import { usePathname } from "@/i18n/navigation";

function countUp(node: HTMLElement) {
  const end = Number(node.dataset.count);
  const begin = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - begin) / 1400);
    node.textContent = String(Math.round(end * (1 - (1 - t) ** 4)));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Marks [data-reveal] parts with data-in once they are on screen; CSS does the moving. Numbers in [data-count] count up. */
export function MotionRoot() {
  const pathname = usePathname();
  const lenis = useLenis();

  useEffect(() => {
    const scrollToHash = () => {
      const hash = window.location.hash.slice(1);
      if (!hash) return;
      const target = document.getElementById(hash);
      if (!target) return;
      if (lenis) {
        lenis.scrollTo(target, { offset: -108 });
      } else {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };

    const timer = window.setTimeout(scrollToHash, 100);
    window.addEventListener("hashchange", scrollToHash);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", scrollToHash);
    };
  }, [pathname, lenis]);

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".mnm");
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    root.dataset.motion = "";
    const seen = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.setAttribute("data-in", "");
          entry.target.querySelectorAll<HTMLElement>("[data-count]").forEach(countUp);
          seen.unobserve(entry.target);
        }),
      // The tall top margin counts anything already scrolled past as seen, so a fast flick never leaves gaps.
      { rootMargin: "99999px 0px -12% 0px" },
    );
    const scan = () => root.querySelectorAll("[data-reveal]:not([data-in])").forEach((node) => seen.observe(node));
    scan();
    const added = new MutationObserver(scan);
    added.observe(root, { childList: true, subtree: true });
    return () => {
      seen.disconnect();
      added.disconnect();
    };
  }, []);
  return null;
}
