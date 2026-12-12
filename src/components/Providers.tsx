"use client";

import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import { ReactLenis } from "lenis/react";
import type { ReactNode } from "react";
import { useReducedMotion } from "@/lib/use-reduced-motion";

/** App-wide animation settings and smooth scrolling, both respecting reduced-motion preferences. */
export function Providers({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <ReactLenis root options={{ lerp: reduced ? 1 : 0.11, smoothWheel: !reduced, stopInertiaOnNavigate: true }}>
          {children}
        </ReactLenis>
      </MotionConfig>
    </LazyMotion>
  );
}
