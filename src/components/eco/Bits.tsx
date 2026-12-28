import { Leaf, Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import type { ReactNode } from "react";
import { percentOff } from "@/lib/eco/types";
import { formatMoney } from "@/lib/money";
import { mediaUrl } from "@/lib/supabase/config";

export function Money({ value, className }: { value: number; className?: string }) {
  return <span className={className}>{formatMoney(useLocale(), value)}</span>;
}

/** Selling price, the struck-through original and the saving, when there is one. */
export function Price({ price, compare, size = "md" }: { price: number; compare: number | null; size?: "md" | "lg" }) {
  const t = useTranslations("eco.product");
  const locale = useLocale();
  const off = percentOff(price, compare);
  return (
    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={`font-semibold text-[var(--eco-forest)] ${size === "lg" ? "text-[1.75rem]" : "text-[1.05rem]"}`}>{formatMoney(locale, price)}</span>
      {off > 0 && compare && (
        <>
          <s className="text-[0.92rem] text-muted"><span className="sr-only">{t("was")} </span>{formatMoney(locale, compare)}</s>
          <span className="eco-badge bg-[var(--eco-earth-soft)] text-[var(--eco-earth)]">{t("off", { percent: off })}</span>
        </>
      )}
    </span>
  );
}

export function Stars({ value, count, size = "sm" }: { value: number; count?: number; size?: "sm" | "md" }) {
  const t = useTranslations("eco.product");
  const rounded = Math.round(value * 2) / 2;
  const icon = size === "md" ? "size-[1.15rem]" : "size-4";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span role="img" aria-label={t("rating", { value: rounded })} className="inline-flex text-[var(--eco-earth)]">
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} aria-hidden="true" className={`${icon} ${n <= rounded ? "fill-current" : n - 0.5 === rounded ? "fill-current opacity-50" : "opacity-35"}`} />
        ))}
      </span>
      {count !== undefined && <span className="text-sm text-muted">({count})</span>}
    </span>
  );
}

/** A product picture from storage, or a calm placeholder while none is uploaded. */
export function ProductImage({ path, alt, sizes, priority = false, className = "" }: { path: string | null; alt: string; sizes: string; priority?: boolean; className?: string }) {
  if (!path) {
    return (
      <div className={`eco-placeholder absolute inset-0 grid place-items-center ${className}`}>
        <Leaf aria-hidden="true" className="size-10 text-[var(--eco-sage)]" strokeWidth={1.4} />
        <span className="sr-only">{alt}</span>
      </div>
    );
  }
  return <Image src={mediaUrl(path)} alt={alt} fill sizes={sizes} priority={priority} className={`object-cover ${className}`} />;
}

export function SectionTitle({ eyebrow, title, text, action, id }: { eyebrow?: string; title: string; text?: string; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4 sm:mb-9">
      <div className="max-w-2xl">
        {eyebrow && <p className="eco-eyebrow mb-2">{eyebrow}</p>}
        <h2 id={id} className="eco-display text-[clamp(1.7rem,1.2rem+1.8vw,2.6rem)] text-[var(--eco-forest)]">{title}</h2>
        {text && <p className="mt-3 text-[1.05rem] text-muted">{text}</p>}
      </div>
      {action}
    </div>
  );
}

const statusTone: Record<string, string> = {
  pending_payment: "bg-[#fdf0d9] text-[#8a5a12]", payment_failed: "bg-[#fbe3df] text-[#9b3324]", confirmed: "bg-[var(--eco-sage-soft)] text-[var(--eco-forest)]",
  processing: "bg-[#e3eef7] text-[#1f4f74]", packed: "bg-[#e3eef7] text-[#1f4f74]", shipped: "bg-[#e3eef7] text-[#1f4f74]",
  out_for_delivery: "bg-[#e3eef7] text-[#1f4f74]", delivered: "bg-[var(--eco-forest)] text-white", cancellation_requested: "bg-[#fdf0d9] text-[#8a5a12]",
  cancelled: "bg-[#efeae2] text-[#5a5248]", refund_initiated: "bg-[#fdf0d9] text-[#8a5a12]", refunded: "bg-[#efeae2] text-[#5a5248]",
  unpaid: "bg-[#efeae2] text-[#5a5248]", paid: "bg-[var(--eco-sage-soft)] text-[var(--eco-forest)]", failed: "bg-[#fbe3df] text-[#9b3324]",
  partially_refunded: "bg-[#fdf0d9] text-[#8a5a12]",
};

export function StatusBadge({ status, children }: { status: string; children: ReactNode }) {
  return <span className={`eco-badge !text-[0.82rem] ${statusTone[status] ?? "bg-[#efeae2] text-[#5a5248]"}`}>{children}</span>;
}
