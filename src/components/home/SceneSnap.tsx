"use client";

import Snap from "lenis/snap";
import { useLenis } from "lenis/react";
import { useEffect } from "react";
import { useReducedMotion } from "@/lib/use-reduced-motion";

/**
 * Settles on a scene when the mouse wheel stops close to its start, and never otherwise.
 * Touch devices use the equivalent CSS scroll snapping in globals.css.
 */
export function SceneSnap() {
  const lenis = useLenis();
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!lenis || reduced || !window.matchMedia("(pointer: fine)").matches) return;
    const snap = new Snap(lenis, { type: "proximity", distanceThreshold: "16%", debounce: 220, duration: 0.8 });
    const remove = [...document.querySelectorAll<HTMLElement>("[data-scene]")].map((scene) =>
      snap.addElement(scene, { align: "start", ignoreTransform: true }),
    );
    return () => {
      remove.forEach((stop) => stop());
      snap.destroy();
    };
  }, [lenis, reduced]);

  return null;
}
