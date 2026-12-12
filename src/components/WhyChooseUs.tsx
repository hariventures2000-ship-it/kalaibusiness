import { features } from "@/data/features";
import { Reveal } from "./ui/Reveal";
import { SectionHeading } from "./ui/SectionHeading";

export function WhyChooseUs() {
  return (
    <section id="why-choose-us" tabIndex={-1} aria-labelledby="why-title" className="on-light relative overflow-hidden py-20 [--accent:#7c3aed] sm:py-28">
      <div aria-hidden="true" className="orb -top-40 right-[-10%] size-[42rem] opacity-35" />
      <div aria-hidden="true" className="orb -bottom-52 left-[-8%] size-[40rem] opacity-45 [--orb:var(--color-cyan)]" />
      <div className="container-page relative grid gap-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)] lg:gap-16">
        <div className="lg:sticky lg:top-32 lg:self-start">
          <SectionHeading id="why-title" title="Why choose us?" text="Your trust is the foundation of everything we do." />
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 sm:gap-5">
          {features.map(({ icon: Icon, title, text }, index) => (
            <Reveal key={title} as="li" delay={(index % 2) * 0.1}>
              <div className="glass glass-glow group h-full rounded-3xl p-6 transition-transform duration-500 ease-out-soft hover:-translate-y-1 sm:p-7">
                <Icon
                  aria-hidden="true"
                  strokeWidth={1.6}
                  className="size-9 text-violet-deep transition-transform duration-500 ease-out-soft group-hover:scale-112 group-hover:-rotate-6"
                />
                <h3 className="card-title mt-5 text-xl">{title}</h3>
                <p className="mt-2 text-muted">{text}</p>
              </div>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
