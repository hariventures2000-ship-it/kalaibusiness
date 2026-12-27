"use client";

import { useEffect, useRef, useState } from "react";
import { BASE_PATH, company, slides, stock } from "@/lib/mnm/content";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Photo } from "./Photo";

const SECONDS = 8;

const SCENES = { home: stock.dusk, bridge: stock.lift, foundation: stock.rebar };

export function HeroSlider() {
  const [{ at, from, turn }, setSlide] = useState({ at: 0, from: -1, turn: 1 });
  const [playing, setPlaying] = useState(true);
  const [inView, setInView] = useState(true);
  const sectionRef = useRef<HTMLElement>(null);
  const hover = useRef(false);
  const start = useRef(0);

  const go = (step: number, exact?: number) =>
    setSlide((now) => {
      const next = exact ?? (now.at + step + slides.length) % slides.length;
      return next === now.at ? now : { at: next, from: now.at, turn: step };
    });

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !inView || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      if (!hover.current && !document.hidden) go(1);
    }, SECONDS * 1000);
    return () => window.clearInterval(timer);
  }, [playing, inView, at]);

  return (
    <section
      ref={sectionRef}
      className="mnm-hero"
      data-slide={slides[at].id}
      data-turn={turn}
      aria-roledescription="carousel"
      aria-label="KALAI CONSTRUCTION"
      onPointerEnter={(event) => (hover.current = event.pointerType === "mouse")}
      onPointerLeave={() => (hover.current = false)}
      onTouchStart={(event) => (start.current = event.touches[0].clientX)}
      onTouchEnd={(event) => {
        const moved = event.changedTouches[0].clientX - start.current;
        if (Math.abs(moved) > 60) go(moved < 0 ? 1 : -1);
      }}
    >
      {slides.map((slide, index) => {
        const Title = index === 0 ? "h1" : "h2";
        return (
          <div
            key={slide.id}
            className={`mnm-slide mnm-slide--${slide.id}`}
            data-state={index === at ? (from < 0 ? "first" : "in") : index === from ? "out" : "off"}
            inert={index !== at}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${slides.length}`}
          >
            <Photo picture={SCENES[slide.id]} priority={index === 0} className="mnm-scene" sizes="(max-width: 860px) 300vw, 150vw" />
            <div className="mnm-slide-copy">
              <Title>
                {slide.title.map((line, i) => (
                  <span key={line} className="mnm-line" style={{ "--i": i } as React.CSSProperties}>
                    <span>{line} </span>
                  </span>
                ))}
              </Title>
              <p>{slide.text}</p>
              <div className="mnm-actions">
                <Button href={`${BASE_PATH}/contact`}>Get a Quote</Button>
                <Button href={`${BASE_PATH}/services`} kind="line">
                  Our Services
                </Button>
                <Button href={company.whatsappHref} kind="line">
                  WhatsApp
                </Button>
              </div>
            </div>
          </div>
        );
      })}
      <div className="mnm-hero-bar">
        <div className="mnm-dots">
          {slides.map((slide, index) => (
            <button key={slide.id} type="button" aria-label={`Go to slide ${index + 1}`} aria-current={index === at} onClick={() => go(index > at ? 1 : -1, index)}>
              <i data-playing={playing && inView ? "" : undefined} />
            </button>
          ))}
        </div>
        <button type="button" className="mnm-round" aria-label={playing ? "Pause slides" : "Play slides"} onClick={() => setPlaying(!playing)}>
          <Icon name={playing ? "pause" : "play"} size={18} />
        </button>
        <button type="button" className="mnm-round" aria-label="Previous slide" onClick={() => go(-1)}>
          <Icon name="left" size={20} />
        </button>
        <button type="button" className="mnm-round mnm-next" aria-label="Next slide" onClick={() => go(1)}>
          <Icon name="right" size={20} />
        </button>
      </div>
    </section>
  );
}
