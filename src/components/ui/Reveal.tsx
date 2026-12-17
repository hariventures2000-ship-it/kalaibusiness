"use client";

import * as m from "motion/react-m";
import type { ReactNode } from "react";

interface RevealProps {
  children: ReactNode;
  className?: string;
  /** Seconds to wait once the element is in view; use small steps to stagger a row. */
  delay?: number;
  /** Direction the content travels in from. */
  from?: "below" | "left" | "right" | "depth" | "zoom";
  as?: "div" | "li";
}

const offsets = {
  below: { y: 32 },
  left: { x: -48 },
  right: { x: 48 },
  depth: { y: 90, rotateX: -14, transformPerspective: 1100 },
  zoom: { scale: 0.9, y: 40 },
};

/** Fades content in the first time it scrolls into view. */
export function Reveal({ children, className, delay = 0, from = "below", as = "div" }: RevealProps) {
  const Tag = as === "li" ? m.li : m.div;
  return (
    <Tag
      data-reveal=""
      className={className}
      initial={{ opacity: 0, ...offsets[from] }}
      whileInView={{ opacity: 1, x: 0, y: 0, scale: 1, rotateX: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.75, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </Tag>
  );
}
