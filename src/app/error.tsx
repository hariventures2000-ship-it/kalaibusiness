"use client";

import { buttonClass } from "@/components/ui/Button";

export default function ErrorPage() {
  return (
    <div className="container-page grid min-h-[80svh] content-center pt-32 pb-20">
      <h1 className="section-title">This page didn&apos;t load</h1>
      <p className="mt-4 max-w-[48ch] text-lg text-muted">Something went wrong on our side. Reloading usually fixes it.</p>
      <div className="mt-8">
        <button type="button" onClick={() => window.location.reload()} className={buttonClass()}>
          Reload the page
        </button>
      </div>
    </div>
  );
}
