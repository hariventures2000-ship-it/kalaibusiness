"use client";

import { useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useRef, type ReactNode } from "react";
import { useReducedMotion } from "@/lib/use-reduced-motion";

/** Gives a section its own entrance and lets it recede as the next one arrives. */
export function Scene({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress: enter } = useScroll({ target: ref, offset: ["start end", "start 0.35"] });
  const { scrollYProgress: leave } = useScroll({ target: ref, offset: ["end 0.6", "end start"] });
  const y = useTransform(() => (reduced ? 0 : (1 - enter.get()) * 60 - leave.get() * 50));
  const scale = useTransform(() => (reduced ? 1 : 1 - leave.get() * 0.05));
  const opacity = useTransform(() => (reduced ? 1 : 1 - leave.get() * 0.75));

  return (
    <div ref={ref} className="relative w-full">
      <m.div style={{ y, scale, opacity, transformOrigin: "50% 100%" }}>{children}</m.div>
    </div>
  );
}
