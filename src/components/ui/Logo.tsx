/** The "K" mark is built from three pieces, one for each business. */
export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true" focusable="false">
      <path d="M6 4h8v32H6z" fill="#A78BFA" />
      <path d="M34 4H23.6L16 14.6V20l3.2 1.6z" fill="#38D9F8" />
      <path d="M16 22.4 25 36h10.2L21.4 16.6 16 21z" fill="currentColor" />
    </svg>
  );
}

export function Logo({ large = false }: { large?: boolean }) {
  if (large) {
    return (
      <span className="flex items-center gap-4">
        <LogoMark className="size-[clamp(3rem,7svh,4.5rem)]" />
        <span className="display text-[clamp(1.4rem,3.6svh,2.1rem)] whitespace-nowrap tracking-normal">KALAI AGENCY</span>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-2 sm:gap-2.5">
      <LogoMark className="size-8 sm:size-9" />
      <span className="display text-[clamp(0.8rem,3.9vw,0.95rem)] whitespace-nowrap tracking-normal">KALAI AGENCY</span>
    </span>
  );
}
