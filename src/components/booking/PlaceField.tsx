"use client";

import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { searchPlaces } from "@/actions/booking";
import type { PlaceSuggestion } from "@/lib/maps";
import { Field } from "../ui/Form";

interface PlaceFieldProps {
  label: ReactNode;
  value: { text: string; placeId: string };
  onChange: (value: { text: string; placeId: string }) => void;
  /** Off when map search is not set up: the field is then plain text. */
  search: boolean;
  /** One per booking form, so Google counts the typing and the choice as one search. */
  sessionToken: string;
  error?: string;
  hint?: ReactNode;
  className?: string;
}

/**
 * An address box with suggestions from Google Places, fetched through this site's server.
 * Typing freely still works; only a chosen suggestion lets the server measure the route.
 */
export function PlaceField({ label, value, onChange, search, sessionToken, error, hint, className }: PlaceFieldProps) {
  const t = useTranslations("booking.journey");
  const list = useId();
  const [options, setOptions] = useState<PlaceSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const latest = useRef(0);

  useEffect(() => {
    if (!search || value.placeId || value.text.trim().length < 3) return;
    const ticket = ++latest.current;
    const timer = window.setTimeout(async () => {
      const found = await searchPlaces(value.text, sessionToken).catch(() => []);
      if (ticket !== latest.current) return;
      setOptions(found);
      setActive(-1);
      setOpen(found.length > 0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search, sessionToken, value.text, value.placeId]);

  function choose(option: PlaceSuggestion) {
    onChange({ text: [option.main, option.secondary].filter(Boolean).join(", ").slice(0, 200), placeId: option.placeId });
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (current + step + options.length) % options.length);
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      choose(options[active]);
    } else if (event.key === "Escape") setOpen(false);
  }

  const shownHint = search && value.placeId ? <span className="inline-flex items-center gap-1.5 text-[#7be8a4]"><MapPin aria-hidden="true" className="size-3.5" /> {t("placeChosen")}</span> : hint;

  return (
    <Field label={label} hint={shownHint} error={error} className={className}>
      {(props) => (
        <div className="relative">
          <input
            {...props}
            value={value.text}
            maxLength={200}
            autoComplete="off"
            required
            role={search ? "combobox" : undefined}
            aria-autocomplete={search ? "list" : undefined}
            aria-expanded={search ? open : undefined}
            aria-controls={search ? list : undefined}
            aria-activedescendant={open && active >= 0 ? `${list}-${active}` : undefined}
            onChange={(event) => {
              onChange({ text: event.target.value, placeId: "" });
              if (event.target.value.trim().length < 3) setOpen(false);
            }}
            onKeyDown={onKeyDown}
            onBlur={() => window.setTimeout(() => setOpen(false), 150)}
            onFocus={() => options.length > 0 && !value.placeId && setOpen(true)}
          />
          {open && (
            <ul id={list} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-line bg-navy p-1.5 shadow-2xl" data-lenis-prevent="">
              {options.map((option, index) => (
                <li
                  key={option.placeId}
                  id={`${list}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    choose(option);
                  }}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 ${index === active ? "bg-white/10" : "hover:bg-white/6"}`}
                >
                  <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-cyan" />
                  <span className="min-w-0">
                    <span className="block break-words">{option.main}</span>
                    {option.secondary && <span className="block break-words text-sm text-muted">{option.secondary}</span>}
                  </span>
                </li>
              ))}
              <li aria-hidden="true" className="px-3 pt-1.5 pb-1 text-right text-xs text-muted">Google</li>
            </ul>
          )}
        </div>
      )}
    </Field>
  );
}
