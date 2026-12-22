"use client";

import { Printer } from "lucide-react";

export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="button no-print">
      <Printer aria-hidden="true" className="size-4" /> {label}
    </button>
  );
}
