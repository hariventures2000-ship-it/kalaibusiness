"use client";

import { useScroll, useSpring } from "motion/react";
import * as m from "motion/react-m";
import { usePathname } from "@/i18n/navigation";

export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 28, restDelta: 0.001 });
  const pathname = usePathname();
  if (pathname.startsWith("/dashboard") || pathname.startsWith("/businesses/kalai-construction") || pathname.startsWith("/businesses/kalai-eco-plates")) return null;
  return (
    <m.div
      aria-hidden="true"
      style={{ scaleX }}
      className="print:hidden fixed inset-x-0 top-0 z-[60] h-[3px] origin-left bg-linear-to-r from-violet to-cyan"
    />
  );
}
