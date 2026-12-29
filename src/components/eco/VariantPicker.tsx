"use client";

import { CircleCheck, LoaderCircle, Minus, Plus, ShoppingBag, Zap } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { useMoney } from "@/components/booking/use-money";
import { SiteLink } from "@/components/ui/SiteLink";
import { storePath, type Variant } from "@/lib/eco/types";
import { Price } from "./Bits";
import { useCart } from "./CartProvider";

/** How many can be bought: within the pack's limits and what is in stock. */
const limits = (variant: Variant) => ({ min: variant.min_quantity, max: Math.min(variant.stock, variant.max_quantity ?? 10000) });

export function QuantityStepper({ value, min, max, onChange, label, disabled }: { value: number; min: number; max: number; onChange: (value: number) => void; label: string; disabled?: boolean }) {
  const t = useTranslations("eco.cart");
  return (
    <div className="inline-flex items-center rounded-full border border-[var(--line)] bg-white">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={disabled || value <= min} aria-label={t("less")} className="eco-icon-btn disabled:opacity-35">
        <Minus aria-hidden="true" className="size-4" />
      </button>
      <input
        type="number"
        inputMode="numeric"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isInteger(next)) onChange(Math.min(Math.max(next, min), Math.max(max, min)));
        }}
        className="w-14 bg-transparent text-center font-semibold [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={disabled || value >= max} aria-label={t("more")} className="eco-icon-btn disabled:opacity-35">
        <Plus aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

/** Pick a pack, choose how many, add to cart. Nothing is added until a pack is chosen. */
export function VariantPicker({ variants, onVariant, compact = false }: { variants: Variant[]; onVariant?: (variant: Variant | null) => void; compact?: boolean }) {
  const t = useTranslations("eco.product");
  const cart = useCart();
  const money = useMoney();
  const router = useRouter();
  const id = useId();
  const [selected, setSelected] = useState<Variant | null>(variants.length === 1 ? variants[0] : null);
  const [quantity, setQuantity] = useState(selected?.min_quantity ?? 1);
  const [prompt, setPrompt] = useState(false);
  // Shown here as well as in the corner notice: a quick-view dialog sits above that notice.
  const [added, setAdded] = useState(false);
  const [working, start] = useTransition();

  const choose = (variant: Variant) => {
    setSelected(variant);
    setQuantity(variant.min_quantity);
    setPrompt(false);
    setAdded(false);
    onVariant?.(variant);
  };
  const shown = selected ?? variants.reduce((low, v) => (v.price < low.price ? v : low), variants[0]);
  const range = selected ? limits(selected) : null;
  const soldOut = selected ? range!.max < range!.min : variants.every((v) => limits(v).max < limits(v).min);

  const submit = (buyNow: boolean) => {
    if (!selected) {
      setPrompt(true);
      document.getElementById(`${id}-packs`)?.focus();
      return;
    }
    setAdded(false);
    start(async () => {
      const ok = await cart.add(selected.id, quantity);
      if (ok && !buyNow) setAdded(true);
      if (ok && buyNow) router.push(storePath("/cart"));
    });
  };

  if (variants.length === 0) return <p className="text-muted">{t("unavailable")}</p>;

  return (
    <div className="grid gap-5">
      <div>
        <Price price={shown.price} compare={shown.compare_at_price} size={compact ? "md" : "lg"} />
        {!selected && variants.length > 1 && <p className="mt-1 text-sm text-muted">{t("fromPrice")}</p>}
        <p className="mt-1 text-sm text-muted">{t("taxNote")}</p>
      </div>

      {variants.length > 1 && (
        <fieldset>
          <legend id={`${id}-packs`} tabIndex={-1} className="mb-2.5 font-semibold outline-none">{t("choosePack")}</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby={`${id}-packs`}>
            {variants.map((variant) => {
              const { min, max } = limits(variant);
              const out = max < min;
              const isOn = selected?.id === variant.id;
              return (
                <button
                  key={variant.id}
                  type="button"
                  role="radio"
                  aria-checked={isOn}
                  onClick={() => choose(variant)}
                  className={`rounded-2xl border px-4 py-2.5 text-left transition-colors ${isOn ? "border-[var(--eco-forest)] bg-[var(--eco-sage-soft)]" : "border-[var(--line)] bg-white hover:border-[var(--eco-sage)]"} ${out ? "opacity-60" : ""}`}
                >
                  <span className="block font-medium">{variant.name}</span>
                  <span className="block text-sm text-muted">{out ? t("soldOut") : money(variant.price)}</span>
                </button>
              );
            })}
          </div>
          {prompt && <p role="alert" className="mt-2 font-medium text-[var(--eco-red)]">{t("choosePackFirst")}</p>}
        </fieldset>
      )}

      {selected && (
        <p className="text-sm">
          {range!.max < range!.min ? (
            <span className="font-medium text-[var(--eco-red)]">{t("soldOut")}</span>
          ) : selected.stock <= 10 ? (
            <span className="font-medium text-[var(--eco-earth)]">{t("fewLeft", { count: selected.stock })}</span>
          ) : (
            <span className="font-medium text-[var(--eco-forest)]">{t("inStock")}</span>
          )}
          {selected.min_quantity > 1 && <span className="text-muted"> · {t("minimum", { count: selected.min_quantity })}</span>}
          {selected.max_quantity && <span className="text-muted"> · {t("maximum", { count: selected.max_quantity })}</span>}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {selected && range!.max >= range!.min && (
          <QuantityStepper value={quantity} min={range!.min} max={range!.max} onChange={(value) => { setQuantity(value); setAdded(false); }} label={t("quantity")} />
        )}
        <button type="button" onClick={() => submit(false)} disabled={working || soldOut} className="eco-btn eco-btn-primary min-w-44 grow sm:grow-0">
          {working ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <ShoppingBag aria-hidden="true" className="size-4" />}
          {soldOut ? t("soldOut") : t("addToCart")}
        </button>
        {!compact && !soldOut && (
          <button type="button" onClick={() => submit(true)} disabled={working} className="eco-btn eco-btn-outline grow sm:grow-0">
            <Zap aria-hidden="true" className="size-4" /> {t("buyNow")}
          </button>
        )}
      </div>
      <p role="status" aria-live="polite" className={added ? "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-[var(--eco-sage-soft)] px-4 py-3 font-medium text-[var(--eco-forest)]" : "sr-only"}>
        {added && (
          <>
            <CircleCheck aria-hidden="true" className="size-5" />
            <span>{t("addedCount", { count: quantity, name: selected?.name ?? "" })}</span>
            <SiteLink href={storePath("/cart")} className="underline underline-offset-4">{t("viewCart")}</SiteLink>
          </>
        )}
      </p>
    </div>
  );
}
