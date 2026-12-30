/** The studio that built this site: its mark and name. The words before the name come translated. */
export function CreatedBy({ label, compact = false, className = "" }: { label: string; compact?: boolean; className?: string }) {
  return (
    <p className={`inline-flex items-center gap-2 text-sm ${className}`}>
      {/* A small local picture: a plain img avoids the image optimiser for an 18 KB file. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/hari-ventures-mark.webp" alt="" width={24} height={24} className="size-6 shrink-0" loading="lazy" decoding="async" />
      <span className={compact ? "sr-only" : ""}>
        {label} <span className="font-semibold">Hari Ventures</span>
      </span>
    </p>
  );
}
