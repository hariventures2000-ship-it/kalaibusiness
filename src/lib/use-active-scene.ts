"use client";

import { useEffect, useState } from "react";
import { usePathname } from "@/i18n/navigation";
import { scenes } from "@/data/navigation";

export type SceneId = (typeof scenes)[number]["id"];

/** The homepage scene crossing the middle of the screen. */
export function useActiveScene(): SceneId {
  const pathname = usePathname();
  const [active, setActive] = useState<SceneId>("home");

  useEffect(() => {
    if (pathname !== "/") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.find((item) => item.isIntersecting);
        if (entry) setActive(entry.target.id as SceneId);
      },
      { rootMargin: "-48% 0px -51% 0px" },
    );
    for (const { id } of scenes) {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [pathname]);

  return active;
}
