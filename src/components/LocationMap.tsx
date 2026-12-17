import { MapPin, Navigation } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getCompany } from "@/lib/content";
import { Scene } from "./home/Scene";
import { buttonClass } from "./ui/Button";
import { Reveal } from "./ui/Reveal";
import { SectionHeading } from "./ui/SectionHeading";

export async function LocationMap() {
  const t = await getTranslations("location");
  const { address, links } = await getCompany();
  return (
    <section id="location" data-scene="" tabIndex={-1} aria-labelledby="location-title" className="on-light scene relative overflow-hidden py-20 [--accent:#7c3aed] sm:py-28">
      <Scene>
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHeading id="location-title" title={t("title")} text={t("text")} />
            {links.directions && (
              <a href={links.directions} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
                <Navigation aria-hidden="true" className="size-4" /> {t("directions")}
              </a>
            )}
          </div>

          <Reveal from="zoom" className="mt-10">
            {links.mapEmbed ? (
              <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-[var(--glass-shadow)]">
                <iframe
                  src={links.mapEmbed}
                  title={t("mapTitle")}
                  loading="lazy"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="block h-[22rem] w-full border-0 sm:h-[30rem]"
                />
                {address && (
                  <address className="flex items-start gap-3 p-5 text-lg not-italic sm:p-6">
                    <MapPin aria-hidden="true" className="mt-1 size-5 shrink-0 text-accent" /> {address}
                  </address>
                )}
              </div>
            ) : (
              <div className="grid min-h-[18rem] place-content-center justify-items-center rounded-3xl border border-dashed border-violet-deep/40 bg-white/60 p-8 text-center">
                <MapPin aria-hidden="true" strokeWidth={1.4} className="size-12 text-accent" />
                <p className="card-title mt-4 text-xl">{t("emptyTitle")}</p>
                <p className="mt-1 max-w-[44ch] text-muted">{t("emptyText")}</p>
              </div>
            )}
          </Reveal>
        </div>
      </Scene>
    </section>
  );
}
