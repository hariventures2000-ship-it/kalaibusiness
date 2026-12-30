"use client";

import { useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useRef } from "react";
import { useReducedMotion } from "@/lib/use-reduced-motion";

const strokes = ["#a78bfa", "#38d9f8", "#ffffff"];

/** A level line at height y, drawn from the left edge to the given share of the width. */
const levelLine = (y: number, share: number) => `M0 ${y}H${(share * 1000).toFixed(1)}`;

/**
 * Blends one scene's background into the next with a straight, level edge.
 * Three brand-coloured lines draw themselves from left to right as you scroll, and the next
 * scene's colour rises underneath them. Nothing ever tilts.
 */
export function SceneDivider({ from, to }: { from: string; to: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end 0.3"] });
  // Height of the edge, in a 0–100 box: it rises from near the bottom to the middle.
  const edge = useTransform(scrollYProgress, [0, 1], reduced ? [60, 60] : [92, 60]);
  const shape = useTransform(edge, (y) => `M0 100V${y}H1000V100Z`);
  // How far across the lines have been drawn, from the left edge (0) to the right (1).
  const length = useTransform(scrollYProgress, [0, 0.9], reduced ? [1, 1] : [0, 1]);
  // Three level lines just above the edge, 7 units apart, each growing from left to right.
  const lines = [
    useTransform(() => levelLine(edge.get() - 10, length.get())),
    useTransform(() => levelLine(edge.get() - 17, length.get())),
    useTransform(() => levelLine(edge.get() - 24, length.get())),
  ];

  return (
    <div ref={ref} aria-hidden="true" className="relative -my-px h-[clamp(3.5rem,9vw,8.5rem)] overflow-hidden" style={{ background: from }}>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
        {strokes.map((stroke, index) => (
          <m.path
            key={stroke}
            d={lines[index]}
            fill="none"
            stroke={stroke}
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
            opacity={0.65 - index * 0.15}
          />
        ))}
        <m.path d={shape} style={{ fill: to }} />
      </svg>
    </div>
  );
}
