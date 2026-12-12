import { businesses } from "@/data/businesses";
import { BusinessCard } from "./BusinessCard";
import { Reveal } from "./ui/Reveal";
import { SectionHeading } from "./ui/SectionHeading";

export function Businesses({ title = "Our Businesses", text = "Different industries. Shared commitment to excellence." }) {
  return (
    <section id="businesses" tabIndex={-1} aria-labelledby="businesses-title" className="relative overflow-hidden bg-ink py-20 sm:py-28">
      <div aria-hidden="true" className="orb top-1/4 -left-64 size-[44rem] opacity-25" />
      <div className="container-page relative">
        <SectionHeading id="businesses-title" title={title} text={text} />
        <ul className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {businesses.map((business, index) => (
            <Reveal key={business.slug} as="li" delay={index * 0.12} className="md:last:col-span-2 lg:last:col-span-1">
              <BusinessCard business={business} />
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
