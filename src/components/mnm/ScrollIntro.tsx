"use client";

import { useLenis } from "lenis/react";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import "../../../public/mnm/kalai-scroll-intro/scroll-intro.css";

declare global {
  interface Window {
    ScrollIntro?: {
      start: (root: HTMLElement) => () => void;
    };
  }
}

export function ScrollIntro() {
  const sectionRef = useRef<HTMLElement>(null);
  const [scriptReady, setScriptReady] = useState(
    () => typeof window !== "undefined" && Boolean(window.ScrollIntro),
  );

  useEffect(() => {
    if (!scriptReady) return;
    const el = sectionRef.current;
    if (!el || !window.ScrollIntro) return;
    const stop = window.ScrollIntro.start(el);
    return () => {
      stop?.();
    };
  }, [scriptReady]);

  // "Skip intro": the intro script jumps with the browser's own scroll, but the site's smooth
  // scrolling (Lenis) keeps its own position and pulled the page straight back. Lenis makes the jump
  // instead, before the script's handler runs.
  const lenis = useLenis();
  useEffect(() => {
    const button = sectionRef.current?.querySelector<HTMLButtonElement>(".si-skip");
    if (!button || !lenis) return;
    const skip = (event: MouseEvent) => {
      const section = sectionRef.current;
      if (!section) return;
      event.stopImmediatePropagation();
      lenis.scrollTo(section.getBoundingClientRect().bottom + window.scrollY, { immediate: true, force: true });
      // Moves keyboard users past the intro too.
      section.nextElementSibling?.querySelector<HTMLElement>("h1, h2, a, button")?.focus({ preventScroll: true });
    };
    button.addEventListener("click", skip, { capture: true });
    return () => button.removeEventListener("click", skip, { capture: true });
  }, [lenis]);

  return (
    <>
      <Script
        src="/mnm/kalai-scroll-intro/scroll-intro.js?v=11"
        strategy="afterInteractive"
        onLoad={() => setScriptReady(true)}
      />
      <section
        ref={sectionRef}
        className="si-intro"
        data-base="/mnm/kalai-scroll-intro/"
        data-frames="200"
        aria-label="Building introduction"
      >
        <div className="si-stage">
          <canvas
            className="si-canvas"
            role="img"
            aria-label="A palm-lined walkway at sunset leads to a modern building. The view moves through the entrance doors to the Kalai Constructions logo in the lobby."
          />
          <div className="si-text" data-from="0" data-to="0.15">
            <p className="si-big">
              <span>Every</span> <span>great</span> <span>place</span> <span>begins</span> <span>with</span> <span>a</span> <span>vision.</span>
            </p>
            <p className="si-small">Yours could begin here.</p>
          </div>
          <div className="si-text si-left" data-from="0.18" data-to="0.32">
            <p className="si-big">
              <span>We</span> <span>give</span> <span>it</span> <span>a</span> <span>foundation.</span>
            </p>
            <p className="si-small">Planning, permitting and construction, managed by one team.</p>
          </div>
          <div className="si-text si-right" data-from="0.345" data-to="0.475">
            <p className="si-big">
              <span>Built</span> <span>on</span> <span>trust.</span> <span>Made</span> <span>to</span> <span>last.</span>
            </p>
            <p className="si-small">Durability and safety at every stage.</p>
          </div>
          <div className="si-text" data-from="0.5" data-to="0.62">
            <p className="si-big">
              <span>Step</span> <span>inside.</span>
            </p>
            <p className="si-small">See what we can build together.</p>
          </div>
          <div className="si-hint">Scroll to enter</div>
          <button className="si-skip" type="button">
            Skip intro
          </button>
        </div>
      </section>
    </>
  );
}
