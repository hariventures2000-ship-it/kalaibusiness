"use client";

import { useMotionValue, useSpring } from "motion/react";
import * as m from "motion/react-m";
import type { PointerEvent, ReactNode } from "react";
import { useReducedMotion } from "@/lib/use-reduced-motion";

/** Leans its content a few degrees towards the mouse. Ignores touch. */
export function Tilt({ children, className, max = 5 }: { children: ReactNode; className?: string; max?: number }) {
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotateX = useSpring(x, { stiffness: 160, damping: 20 });
  const rotateY = useSpring(y, { stiffness: 160, damping: 20 });

  function handleMove(event: PointerEvent<HTMLDivElement>) {
    if (reduced || event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    x.set(((event.clientY - box.top) / box.height - 0.5) * -2 * max);
    y.set(((event.clientX - box.left) / box.width - 0.5) * 2 * max);
  }

  function reset() {
    x.set(0);
    y.set(0);
  }

  return (
    <div className={className} style={{ perspective: 1100 }} onPointerMove={handleMove} onPointerLeave={reset}>
      <m.div className="h-full" style={{ rotateX, rotateY }}>
        {children}
      </m.div>
    </div>
  );
}
