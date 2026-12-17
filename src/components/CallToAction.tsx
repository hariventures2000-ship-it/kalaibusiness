import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Scene } from "./home/Scene";
import { ButtonLink } from "./ui/Button";
import { Reveal } from "./ui/Reveal";
import { SplitText } from "./ui/SplitText";

export function CallToAction() {
  const t = useTranslations();
  return (
    <section id="together" data-scene="" tabIndex={-1} aria-labelledby="cta-title" className="scene relative isolate overflow-hidden bg-ink py-20 sm:py-28">
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <div className="orb -top-1/3 left-[4%] size-[40rem] opacity-70 [animation:drift_15s_ease-in-out_infinite_alternate]" />
        <div className="orb right-[2%] -bottom-1/3 size-[38rem] opacity-55 [--orb:var(--color-cyan)] [animation:drift_18s_ease-in-out_infinite_alternate-reverse]" />
      </div>
      <Scene>
        <div className="container-page">
          <Reveal from="zoom" className="glass rounded-[2rem] px-6 py-14 sm:px-12 sm:py-20 lg:rounded-[2.75rem] lg:px-20">
            <h2 id="cta-title" className="section-title max-w-[18ch] lg:!text-[4rem]">
              <SplitText text={t("cta.title")} />
            </h2>
            <div className="mt-7 flex flex-col justify-between gap-8 xl:flex-row xl:items-end">
              <p className="max-w-[52ch] text-lg text-[#d5d8ea]">
                {t("cta.text")}
              </p>
              <div className="relative flex shrink-0 flex-col gap-3 sm:flex-row">
                <ButtonLink href="/#businesses">
                  {t("hero.explore")} <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover/btn:translate-x-1" />
                </ButtonLink>
                <ButtonLink href="/contact" variant="glass">
                  {t("cta.contact")}
                </ButtonLink>
              </div>
            </div>
          </Reveal>
        </div>
      </Scene>
    </section>
  );
}
