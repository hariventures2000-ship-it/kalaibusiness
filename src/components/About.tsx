import { ArrowRight, Eye, Target } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { businesses } from "@/data/businesses";
import { Scene } from "./home/Scene";
import { ButtonLink } from "./ui/Button";
import { Parallax } from "./ui/Parallax";
import { Reveal } from "./ui/Reveal";
import { SectionHeading } from "./ui/SectionHeading";

// The collage follows the three pieces of the Kalai "K": a pillar and two angled arms.
const shards = [
  "left-0 top-0 h-full w-[34%] [clip-path:polygon(0_0,100%_0,100%_100%,0_100%)]",
  "right-0 top-0 h-[54%] w-[63%] [clip-path:polygon(48%_0,100%_0,30%_100%,0_100%,0_74%)]",
  "right-0 bottom-0 h-[55%] w-[63%] [clip-path:polygon(0_26%,27%_0,100%_100%,50%_100%)]",
];

function Collage() {
  return (
    <div className="relative mx-auto aspect-[10/11] w-full max-w-[34rem]">
      <div aria-hidden="true" className="orb -inset-16 opacity-50" />
      {businesses.map(({ slug, paneImage }, index) => (
        <Parallax key={slug} distance={[14, 34, -10][index]} className={`absolute overflow-hidden ${shards[index]}`}>
          <div className="relative -my-10 h-[calc(100%+5rem)]">
            <Image src={paneImage} alt="" fill placeholder="blur" sizes="(min-width: 64rem) 24rem, 60vw" className="object-cover" />
          </div>
        </Parallax>
      ))}
    </div>
  );
}

/** Company introduction. On the About page its heading is the page heading, so it is left out here. */
export function About({ standalone = false }: { standalone?: boolean }) {
  const t = useTranslations("about");
  const paragraphs = t.raw("paragraphs") as string[];
  const principles = [
    { icon: Target, title: t("missionTitle"), text: t("mission") },
    { icon: Eye, title: t("visionTitle"), text: t("vision") },
  ];
  return (
    <section
      id="about"
      data-scene=""
      tabIndex={-1}
      aria-label={standalone ? t("label") : undefined}
      aria-labelledby={standalone ? undefined : "about-title"}
      className="scene relative overflow-hidden bg-linear-to-b from-navy via-[#1c1b40] to-navy py-20 sm:py-28"
    >
      <Scene>
        <div className="container-page grid items-center gap-14 lg:grid-cols-2 lg:gap-20">
          <Reveal from="left">
            <Collage />
          </Reveal>
          <div>
            {!standalone && <SectionHeading id="about-title" title={t("title")} className="mb-7" />}
            <Reveal className="space-y-4 text-lg text-muted">
              {paragraphs.map((paragraph, index) => (
                <p key={paragraph} className={index === 0 ? "text-xl leading-snug font-medium text-fg" : undefined}>
                  {paragraph}
                </p>
              ))}
            </Reveal>
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {principles.map(({ icon: Icon, title, text }, index) => (
                <Reveal key={title} delay={index * 0.1}>
                  <div className="glass glass-glow h-full rounded-3xl p-6">
                    <Icon aria-hidden="true" strokeWidth={1.6} className="size-8 text-accent" />
                    <h3 className="card-title mt-4 text-xl">{title}</h3>
                    <p className="mt-2 text-base text-muted">{text}</p>
                  </div>
                </Reveal>
              ))}
            </div>
            {!standalone && (
              <Reveal className="mt-8">
                <ButtonLink href="/about" variant="glass">
                  {t("more")} <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover/btn:translate-x-1" />
                </ButtonLink>
              </Reveal>
            )}
          </div>
        </div>
      </Scene>
    </section>
  );
}
