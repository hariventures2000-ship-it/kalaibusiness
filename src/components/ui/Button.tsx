import type { ReactNode } from "react";
import { SiteLink } from "./SiteLink";

type Variant = "primary" | "glass";

const base =
  "group/btn inline-flex min-h-12 items-center justify-center gap-2.5 rounded-full px-6 py-3 text-base font-semibold leading-tight transition duration-300 ease-out-soft active:scale-[0.98] disabled:pointer-events-none";

const variants: Record<Variant, string> = {
  primary:
    "bg-violet-deep text-white shadow-[0_10px_34px_-10px_#8b5cf6,inset_0_1px_0_rgb(255_255_255/0.3)] hover:-translate-y-0.5 hover:bg-[#7a49f0] hover:shadow-[0_16px_44px_-8px_#8b5cf6,inset_0_1px_0_rgb(255_255_255/0.4)]",
  glass:
    "border border-line bg-[var(--glass)] text-fg backdrop-blur-md hover:-translate-y-0.5 hover:border-accent hover:shadow-[0_10px_30px_-14px_var(--accent)]",
};

export const buttonClass = (variant: Variant = "primary", className = "") => `${base} ${variants[variant]} ${className}`;

interface ButtonLinkProps {
  href: string;
  children: ReactNode;
  variant?: Variant;
  className?: string;
}

/** Link styled as a button. Use a real <button> with buttonClass() for actions. */
export function ButtonLink({ href, children, variant, className }: ButtonLinkProps) {
  return (
    <SiteLink href={href} className={buttonClass(variant, className)}>
      {children}
    </SiteLink>
  );
}
