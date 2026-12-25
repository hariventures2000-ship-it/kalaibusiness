"use client";

import { useState } from "react";
import { testimonials } from "@/lib/mnm/content";
import { Icon } from "./Icon";

export function Voices() {
  const [at, setAt] = useState(0);
  const go = (step: number) => setAt((at + step + testimonials.length) % testimonials.length);

  return (
    <div className="mnm-voices" role="group" aria-roledescription="carousel" aria-label="Client reviews">
      <div className="mnm-voices-stage" aria-live="polite">
        {testimonials.map((item, index) => (
          <figure key={item.name} data-active={index === at ? "" : undefined} aria-hidden={index !== at}>
            <blockquote>{item.quote}</blockquote>
            <figcaption>
              <strong>{item.name}</strong> {item.location}
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="mnm-voices-bar">
        <button type="button" className="mnm-round" aria-label="Previous review" onClick={() => go(-1)}>
          <Icon name="left" size={22} />
        </button>
        <button type="button" aria-label="Next review" className="mnm-round mnm-next" onClick={() => go(1)}>
          <Icon name="right" size={22} />
        </button>
        <div className="mnm-dots">
          {testimonials.map((item, index) => (
            <button key={item.name} type="button" aria-label={`Review by ${item.name}`} aria-current={index === at} onClick={() => setAt(index)}>
              <i />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
