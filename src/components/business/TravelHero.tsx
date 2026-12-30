"use client";

import { useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import Image from "next/image";
import { useRef } from "react";
import { getBusiness } from "@/data/businesses";
import { HeroCopy } from "./HeroCopy";
import { useReducedMotion } from "@/lib/use-reduced-motion";

const ROUTE = "M20 310 C 140 330 150 190 270 200 S 420 290 500 190 S 600 40 740 60";

/** Full-bleed scenery with a route that draws itself across the view. */
export function TravelHero() {
  const business = getBusiness("kalai-travels");
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduced ? ["0%", "0%"] : ["0%", "18%"]);

  return (
    <section ref={ref} className="keep-dark relative isolate flex min-h-svh items-end overflow-hidden bg-ink pt-32 pb-16 sm:pb-24">
      <m.div className="absolute inset-0 -z-20" style={{ y }}>
        <m.div
          className="relative h-full"
          initial={{ scale: 1.12 }}
          animate={{ scale: 1.02 }}
          transition={{ duration: 2.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <Image src={business.heroImage} alt="" fill preload placeholder="blur" sizes="100vw" className="object-cover" />
        </m.div>
      </m.div>
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-ink via-ink/35 to-ink/25" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-r from-ink/75 to-transparent" />

      <svg
        aria-hidden="true"
        viewBox="0 0 760 360"
        className="pointer-events-none absolute top-[12%] right-0 -z-10 w-[50%] max-w-[62rem] max-sm:top-[10%] max-sm:w-full max-sm:opacity-60"
        fill="none"
      >
        <mask id="route-mask">
          <m.path
            d={ROUTE}
            stroke="#fff"
            strokeWidth="14"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 3, delay: 0.5, ease: "easeInOut" }}
          />
        </mask>
        <path d={ROUTE} mask="url(#route-mask)" stroke={business.accent} strokeWidth="3" strokeDasharray="3 11" strokeLinecap="round" />
        {[[20, 310], [270, 200], [500, 190], [740, 60]].map(([cx, cy], index) => (
          <m.g key={cx} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 + index * 0.8 }}>
            <circle cx={cx} cy={cy} r="13" fill={business.accent} fillOpacity="0.22" />
            <circle cx={cx} cy={cy} r="5" fill="#fff" />
          </m.g>
        ))}
        {!reduced && (
          <path d="M-11 -8 12 0 -11 8 -6 0z" fill="#fff">
            <animateMotion dur="14s" repeatCount="indefinite" rotate="auto" path={ROUTE} />
          </path>
        )}
      </svg>

      <div className="container-page">
        <div className="max-w-[46rem]">
          <HeroCopy business={business} />
        </div>
      </div>
    </section>
  );
}
