"use client";

import * as m from "motion/react-m";
import Image from "next/image";
import { getBusiness } from "@/data/businesses";
import { HeroCopy } from "./HeroCopy";

// Front elevation of a small building, drawn in the order a draughtsman would work.
const elevation = [
  "M20 470H780",
  "M90 470V170H430V470",
  "M430 470V250H700V470",
  "M70 170H450M410 250H720",
  "M90 270H430M90 370H430M430 360H700",
  "M130 200H210V250H130zM250 200H390V250H250z",
  "M130 300H210V350H130zM250 300H390V350H250z",
  "M130 400H220V470M260 400H390V470",
  "M470 280H660V335H470zM533 280V335M597 280V335",
  "M480 390H570V470M600 390H670V440H600z",
  "M90 500H430M430 500H700M90 490V510M430 490V510M700 490V510",
  "M50 170V470M40 170H60M40 470H60",
];

/** A blueprint that draws itself behind the finished house. */
export function ConstructionHero() {
  const business = getBusiness("kalai-construction");
  return (
    <section className="relative isolate flex min-h-svh items-center overflow-hidden bg-navy pt-28 pb-16">
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-20 bg-[linear-gradient(rgb(160_175_235/0.09)_1px,transparent_1px),linear-gradient(90deg,rgb(160_175_235/0.09)_1px,transparent_1px)] bg-[size:40px_40px]"
      />
      <div aria-hidden="true" className="orb right-[-10%] -bottom-1/3 -z-20 size-[50rem] opacity-30 [--orb:var(--accent)]" />
      <svg
        aria-hidden="true"
        viewBox="0 0 800 530"
        fill="none"
        stroke={business.accent}
        strokeOpacity="0.5"
        strokeWidth="1.5"
        className="absolute top-[10%] left-[44%] -z-10 w-[66%] max-lg:top-[4%] max-lg:left-[-5%] max-lg:w-[125%] max-lg:opacity-35"
      >
        {elevation.map((d, index) => (
          <m.path
            key={d}
            d={d}
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.1, delay: 0.15 + index * 0.16, ease: "easeInOut", opacity: { duration: 0.01, delay: 0.15 + index * 0.16 } }}
          />
        ))}
      </svg>

      <div className="container-page grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
        <HeroCopy business={business} />
        <m.div
          aria-hidden="true"
          className="relative aspect-[4/3] w-full lg:mt-24 lg:aspect-[5/5.2] lg:max-h-[66svh]"
          initial={{ clipPath: "inset(100% 0% 0% 0%)" }}
          animate={{ clipPath: "inset(0% 0% 0% 0%)" }}
          transition={{ duration: 1.3, delay: 0.7, ease: [0.65, 0, 0.2, 1] }}
        >
          <Image
            src={business.heroImage}
            alt=""
            fill
            preload
            placeholder="blur"
            sizes="(min-width: 64rem) 40rem, 100vw"
            className="rounded-sm object-cover object-[62%_50%]"
          />
          <span className="absolute inset-3 border border-white/45" />
        </m.div>
      </div>
    </section>
  );
}
