"use client";

import { useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import Image from "next/image";
import { useRef } from "react";
import { getBusiness } from "@/data/businesses";
import { HeroCopy } from "./HeroCopy";
import { useReducedMotion } from "@/lib/use-reduced-motion";

const leaves = [
  { className: "top-[4%] left-[6%] w-14 sm:w-20", rotate: -28, duration: 6 },
  { className: "top-[18%] -right-[1%] w-12 sm:w-16", rotate: 42, duration: 7.5 },
  { className: "bottom-[5%] left-[12%] w-12 sm:w-16", rotate: 150, duration: 5.4 },
  { className: "right-[10%] bottom-0 w-14 sm:w-24", rotate: 104, duration: 8 },
];

/** The photograph is served on a round plate whose rim turns as the page scrolls. */
export function EcoHero() {
  const business = getBusiness("kalai-eco-plates");
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const rotate = useTransform(scrollYProgress, [0, 1], reduced ? [0, 0] : [0, 70]);

  return (
    <section
      ref={ref}
      className="relative isolate flex min-h-svh items-center overflow-hidden bg-linear-to-br from-[#0b1c22] via-[#0f2b2a] to-navy pt-28 pb-16"
    >
      <div aria-hidden="true" className="orb -top-1/4 right-[-10%] -z-10 size-[54rem] opacity-40 [--orb:#2f9e62] [animation:drift_16s_ease-in-out_infinite_alternate]" />
      <div className="container-page grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
        <HeroCopy business={business} />

        <m.div
          aria-hidden="true"
          className="relative mx-auto aspect-square w-full max-w-[22rem] sm:max-w-[28rem] lg:max-w-[min(36rem,70svh)]"
          initial={{ opacity: 0, scale: 0.82 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.2, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
        >
          <m.svg viewBox="0 0 400 400" className="absolute inset-0" style={{ rotate }}>
            <circle cx="200" cy="200" r="196" fill="rgb(123 232 164 / 0.07)" stroke="rgb(123 232 164 / 0.55)" />
            <circle cx="200" cy="200" r="176" fill="none" stroke="#7be8a4" strokeOpacity="0.7" strokeWidth="13" strokeDasharray="1.5 9" />
          </m.svg>
          <div className="absolute inset-[9.5%] overflow-hidden rounded-full shadow-[0_40px_80px_-30px_#000,0_0_0_6px_rgb(123_232_164/0.18)]">
            <Image
              src={business.heroImage}
              alt=""
              fill
              preload
              placeholder="blur"
              sizes="(min-width: 64rem) 36rem, 28rem"
              className="scale-125 object-cover"
            />
          </div>
          {leaves.map(({ className, rotate: angle, duration }) => (
            <span
              key={className}
              className={`absolute ${className}`}
              style={{ animation: `float ${duration}s ease-in-out infinite alternate` }}
            >
              <svg viewBox="0 0 64 64" style={{ rotate: `${angle}deg` }}>
                <path d="M32 2C52 16 56 42 32 62 8 42 12 16 32 2z" fill="#4fbf7f" />
                <path d="M32 2C52 16 56 42 32 62z" fill="#7be8a4" />
                <path d="M32 8v52M32 24l11-7M32 24l-11-7M32 37l13-8M32 37l-13-8M32 49l9-6M32 49l-9-6" stroke="#17613a" strokeWidth="1.5" fill="none" />
              </svg>
            </span>
          ))}
        </m.div>
      </div>
    </section>
  );
}
