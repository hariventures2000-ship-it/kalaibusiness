"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";

type Theme = "dark" | "light";

// The page's theme lives on <html data-theme>; every switch on the page follows it.
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const read = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

/**
 * Light and dark, like the Kalai Business app's theme setting. The choice is kept in a cookie so the
 * server draws the page in it from the first paint (no flash), and in every tab after a reload.
 * The site's own design is dark, so no cookie means dark.
 */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const t = useTranslations("common");
  const theme = useSyncExternalStore(subscribe, read, () => "dark");

  function toggle() {
    const next: Theme = theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    listeners.forEach((listener) => listener());
    document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "light" ? "#f3f2fb" : "#0a0d1f");
  }

  const label = theme === "light" ? t("themeDark") : t("themeLight");
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={`grid size-10 shrink-0 place-items-center rounded-full text-fg transition-colors hover:bg-[var(--line)] ${className}`}
    >
      {theme === "light" ? <Moon aria-hidden="true" className="size-[1.15rem]" /> : <Sun aria-hidden="true" className="size-[1.15rem]" />}
    </button>
  );
}
