import { useTranslations } from "next-intl";
import { businesses } from "@/data/businesses";
import { BusinessCard } from "./BusinessCard";
import { Scene } from "./home/Scene";
import { Reveal } from "./ui/Reveal";
import { SectionHeading } from "./ui/SectionHeading";

/** "divisions" is the variant used on the About page. */
export function Businesses({ divisions = false }: { divisions?: boolean }) {
  const t = useTranslations("businesses");
  return (
    <section id="businesses" data-scene="" tabIndex={-1} aria-labelledby="businesses-title" className="relative overflow-hidden bg-ink scene py-20 sm:py-28">
      <div aria-hidden="true" className="orb top-1/4 -left-64 size-[44rem] opacity-25" />
      <Scene>
        <div className="container-page relative">
          <SectionHeading id="businesses-title" title={t(divisions ? "divisionsTitle" : "title")} text={t(divisions ? "divisionsText" : "text")} />
          <ul className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {businesses.map((business, index) => (
              <Reveal key={business.slug} as="li" from="depth" delay={index * 0.14} className="md:last:col-span-2 lg:last:col-span-1">
                <BusinessCard business={business} />
              </Reveal>
            ))}
          </ul>
        </div>
      </Scene>
    </section>
  );
}
