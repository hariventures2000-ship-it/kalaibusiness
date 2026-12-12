"use client";

import * as m from "motion/react-m";
import { useEffect, type ReactNode } from "react";

// The first page must appear at once; only later navigations are animated.
let hasNavigated = false;

export default function PageTransition({ children }: { children: ReactNode }) {
  useEffect(() => {
    hasNavigated = true;
  }, []);

  return (
    <m.div
      initial={hasNavigated ? { opacity: 0, y: 14 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </m.div>
  );
}
