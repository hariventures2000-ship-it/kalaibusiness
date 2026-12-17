"use client";

import * as m from "motion/react-m";

/** Raises a heading into view word by word. Splits on spaces only, so Tamil letters stay whole. */
export function SplitText({ text }: { text: string }) {
  return (
    <m.span initial="hidden" whileInView="shown" viewport={{ once: true, amount: 0.5 }} transition={{ staggerChildren: 0.07 }}>
      {text.split(" ").map((word, index) => (
        <span key={index}>
          {index > 0 && " "}
          <span className="-my-[0.18em] inline-block overflow-hidden py-[0.18em] align-bottom">
            <m.span
              className="inline-block"
              variants={{ hidden: { y: "115%" }, shown: { y: 0, transition: { duration: 0.75, ease: [0.22, 1, 0.36, 1] } } }}
            >
              {word}
            </m.span>
          </span>
        </span>
      ))}
    </m.span>
  );
}
