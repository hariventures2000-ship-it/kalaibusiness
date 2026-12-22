"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type ReactNode } from "react";

interface SwitcherProps {
  action: (form: FormData) => Promise<void>;
  label: string;
  current: string;
  options: { value: string; label: string }[];
}

/** Chooses the business every page shows. Saved by the server, which ignores unknown values. */
export function BusinessSwitcher({ action, label, current, options }: SwitcherProps) {
  const [pending, start] = useTransition();
  return (
    <select
      key={current}
      aria-label={label}
      defaultValue={current}
      disabled={pending}
      onChange={(event) => {
        const form = new FormData();
        form.set("business", event.target.value);
        start(() => action(form));
      }}
      className="field min-w-0 flex-1 font-medium disabled:opacity-60 sm:max-w-64 sm:flex-none"
    >
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  );
}

/** A menu that closes with Escape, a click elsewhere, or after choosing something. */
export function ProfileMenu({ initial, name, label, children }: { initial: string; name: string; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      const menu = ref.current;
      if (!menu?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        menu.querySelector("summary")?.focus();
      } else if (menu.querySelector("summary")?.contains(event.target as Node)) return;
      // Links inside finish their own click first.
      setTimeout(() => menu.removeAttribute("open"));
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details ref={ref} className="relative">
      <summary aria-label={label} className="flex min-h-11 list-none items-center gap-2 rounded-full border border-line bg-white/6 p-1 hover:bg-white/12 sm:pr-3 [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="title grid size-9 shrink-0 place-items-center rounded-full bg-violet-deep">{initial}</span>
        <span className="hidden max-w-36 truncate text-[0.95rem] sm:block">{name}</span>
        <ChevronDown aria-hidden="true" className="hidden size-4 sm:block" />
      </summary>
      <div className="absolute right-0 mt-2 grid w-64 gap-1 rounded-2xl border border-line bg-panel p-3 shadow-2xl">{children}</div>
    </details>
  );
}

/** Loads fresh data on a timer while the tab is visible. */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === "visible" && router.refresh(), seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
