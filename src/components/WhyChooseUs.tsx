import { BadgeCheck, Handshake, HeartHandshake, Layers, TrendingUp, UserRoundCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import type { TitledText } from "@/data/businesses";
import { Scene } from "./home/Scene";
import { Reveal } from "./ui/Reveal";
import { SectionHeading } from "./ui/SectionHeading";

// Same order as "why.features" in the dictionaries.
const icons = [BadgeCheck, UserRoundCheck, Layers, Handshake, HeartHandshake, TrendingUp];

export function WhyChooseUs() {
  const t = useTranslations("why");
  const features = t.raw("features") as TitledText[];
  return (
    <section id="why-choose-us" data-scene="" tabIndex={-1} aria-labelledby="why-title" className="on-light scene relative overflow-hidden py-20 [--accent:#7c3aed] sm:py-28">
      <div aria-hidden="true" className="orb -top-40 right-[-10%] size-[42rem] opacity-35" />
      <div aria-hidden="true" className="orb -bottom-52 left-[-8%] size-[40rem] opacity-45 [--orb:var(--color-cyan)]" />
      <Scene>
        <div className="container-page relative grid gap-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)] lg:gap-16">
          <div className="lg:sticky lg:top-32 lg:self-start">
            <SectionHeading id="why-title" title={t("title")} text={t("text")} />
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 sm:gap-5">
            {features.map(({ title, text }, index) => {
              const Icon = icons[index];
              return (
                <Reveal key={title} as="li" from={index % 2 ? "right" : "left"} delay={Math.floor(index / 2) * 0.08}>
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
              );
            })}
          </ul>
        </div>
      </Scene>
    </section>
  );
}
