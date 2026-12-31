export function Logo({ label }: { label: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 40 40" className="size-9 shrink-0" aria-hidden="true" focusable="false">
        <path d="M6 4h8v32H6z" fill="#A78BFA" />
        <path d="M34 4H23.6L16 14.6V20l3.2 1.6z" fill="#38D9F8" />
        <path d="M16 22.4 25 36h10.2L21.4 16.6 16 21z" fill="currentColor" />
      </svg>
      <span className="leading-tight">
        <span className="title block text-[0.95rem] whitespace-nowrap">KALAI AGENCY</span>
        <span className="block text-sm text-muted">{label}</span>
      </span>
    </span>
  );
}
