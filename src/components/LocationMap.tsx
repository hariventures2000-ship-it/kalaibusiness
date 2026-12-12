import { MapPin, Navigation } from "lucide-react";
import { company, directionsHref, mapEmbedSrc } from "@/data/company";
import { buttonClass } from "./ui/Button";
import { Reveal } from "./ui/Reveal";
import { SectionHeading } from "./ui/SectionHeading";

export function LocationMap() {
  return (
    <section id="location" tabIndex={-1} aria-labelledby="location-title" className="on-light relative overflow-hidden py-20 [--accent:#7c3aed] sm:py-28">
      <div className="container-page">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading id="location-title" title="Find us" text="Visit Kalai Agency and connect with our team." />
          {directionsHref && (
            <a href={directionsHref} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
              <Navigation aria-hidden="true" className="size-4" /> Get Directions
            </a>
          )}
        </div>

        <Reveal className="mt-10">
          {mapEmbedSrc ? (
            <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-[var(--glass-shadow)]">
              <iframe
                src={mapEmbedSrc}
                title="Map showing the location of Kalai Agency"
                loading="lazy"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="block h-[22rem] w-full border-0 sm:h-[30rem]"
              />
              {company.address && (
                <address className="flex items-start gap-3 p-5 text-lg not-italic sm:p-6">
                  <MapPin aria-hidden="true" className="mt-1 size-5 shrink-0 text-accent" /> {company.address}
                </address>
              )}
            </div>
          ) : (
            <div className="grid min-h-[18rem] place-content-center justify-items-center rounded-3xl border border-dashed border-violet-deep/40 bg-white/60 p-8 text-center">
              <MapPin aria-hidden="true" strokeWidth={1.4} className="size-12 text-accent" />
              <p className="card-title mt-4 text-xl">Address to be added</p>
              <p className="mt-1 max-w-[44ch] text-muted">The map and directions will appear here once our address is confirmed.</p>
            </div>
          )}
        </Reveal>
      </div>
    </section>
  );
}
