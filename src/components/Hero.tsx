"use client";

import { useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import * as m from "motion/react-m";
import { ArrowRight, Pause, Play } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useEffect, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { businesses } from "@/data/businesses";
import { ButtonLink } from "./ui/Button";
import { Logo } from "./ui/Logo";
import { SiteLink } from "./ui/SiteLink";
import { useReducedMotion } from "@/lib/use-reduced-motion";

const ROTATE_EVERY_MS = 5000;
const EASE = [0.22, 1, 0.36, 1] as const;

/** Moves its children with the mouse. A larger depth moves further, so it reads as closer. */
function Layer({ x, y, depth, className, children }: {
  x: MotionValue<number>;
  y: MotionValue<number>;
  depth: number;
  className: string;
  children: ReactNode;
}) {
  const moveX = useTransform(x, (value) => value * depth);
  const moveY = useTransform(y, (value) => value * depth);
  return (
    <m.div className={className} style={{ x: moveX, y: moveY }}>
      {children}
    </m.div>
  );
}

export function Hero() {
  const t = useTranslations("hero");
  const text = useTranslations("business");
  const headline = t.raw("headline") as string[];
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const rotating = playing && !hovered && !reduced;
  const current = businesses[active];

  // Pointer position relative to the centre of the hero, from -0.5 to 0.5.
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const x = useSpring(pointerX, { stiffness: 60, damping: 18 });
  const y = useSpring(pointerY, { stiffness: 60, damping: 18 });
  const rotateY = useTransform(x, (value) => -9 + value * 13);
  const rotateX = useTransform(y, (value) => 3 - value * 9);

  useEffect(() => {
    if (!rotating) return;
    const timer = setTimeout(() => setActive((index) => (index + 1) % businesses.length), ROTATE_EVERY_MS);
    return () => clearTimeout(timer);
  }, [rotating, active]);

  function handlePointer(event: PointerEvent<HTMLElement>) {
    if (reduced || event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    pointerX.set((event.clientX - box.left) / box.width - 0.5);
    pointerY.set((event.clientY - box.top) / box.height - 0.5);
  }

  function choose(index: number) {
    setActive(index);
    setPlaying(false);
  }

  return (
    <section
      id="home"
      data-scene=""
      tabIndex={-1}
      aria-labelledby="hero-title"
      onPointerMove={handlePointer}
      className="relative isolate flex min-h-svh flex-col justify-center overflow-hidden bg-ink pt-26 pb-10 sm:pt-28 lg:pt-26 lg:pb-16"
      style={{ "--accent": current.accent } as CSSProperties}
    >
      {/* Atmosphere: the whole scene is lit by the business in focus. */}
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        {businesses.map((business, index) => (
          <div
            key={business.slug}
            className="absolute inset-0 scale-110 bg-cover bg-center blur-2xl transition-opacity duration-1000"
            style={{ backgroundImage: `url(${business.paneImage.blurDataURL})`, opacity: index === active ? 0.6 : 0 }}
          />
        ))}
        <div className="absolute inset-0 bg-linear-to-r from-ink via-navy/85 to-plum/55" />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-linear-to-t from-ink to-transparent" />
        <Layer x={x} y={y} depth={-60} className="absolute inset-0">
          <div className="orb -top-[20%] left-[30%] size-[46rem] opacity-45 [animation:drift_16s_ease-in-out_infinite_alternate]" />
          <div className="orb right-[-12%] bottom-[-30%] size-[44rem] opacity-30 [--orb:var(--accent)] [animation:drift_20s_ease-in-out_infinite_alternate-reverse]" />
        </Layer>
      </div>

      <div className="container-page grid gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] lg:grid-rows-[auto_auto] lg:items-center lg:gap-y-8 xl:gap-x-14">
        <div className="lg:self-end">
          {/* Wide screens only: phones show the logo in the header. Fades out sideways when the header shows its own. */}
          <m.div
            aria-hidden="true"
            className="hero-brand mb-6 hidden lg:block"
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: EASE }}
          >
            <Logo large />
          </m.div>
          <h1
            id="hero-title"
            className="display text-[clamp(1.7rem,8.9vw,4.4rem)] uppercase lg:text-[clamp(2.2rem,min(4.3vw,6.4svh),3.9rem)] lang-ta:text-[clamp(1.6rem,8vw,3.8rem)] lg:lang-ta:text-[clamp(1.7rem,min(3.7vw,4.6svh),3.1rem)]"
          >
            {headline.map((line, index) => (
              <span key={line} className="-my-[0.06em] block overflow-hidden py-[0.06em] lang-ta:-my-[0.12em] lang-ta:py-[0.2em]">
                <m.span
                  className="block transition-colors duration-700"
                  style={index > 2 ? { color: "var(--accent)" } : undefined}
                  initial={{ y: "112%" }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.95, delay: 0.1 + index * 0.085, ease: EASE }}
                >
                  {line}{" "}
                </m.span>
              </span>
            ))}
          </h1>
        </div>

        <m.div
          className="relative lg:col-start-2 lg:row-span-2 lg:row-start-1"
          initial={{ opacity: 0, y: 46 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.1, delay: 0.3, ease: EASE }}
          onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(true)}
          onPointerLeave={() => setHovered(false)}
        >
          <div style={{ perspective: 1500 }}>
            <m.ul
              aria-label={t("panes")}
              className="flex h-[17rem] gap-2 sm:h-[24rem] sm:gap-3 lg:h-[clamp(25rem,66svh,40rem)]"
              style={{ rotateX, rotateY }}
            >
              {businesses.map(({ slug, name, href, icon: Icon, accent, paneImage }, index) => {
                const isActive = index === active;
                return (
                  <li
                    key={slug}
                    style={{ "--accent": accent, flexGrow: isActive ? 3.4 : 1 } as CSSProperties}
                    className="keep-dark group relative min-w-0 basis-0 overflow-hidden rounded-2xl shadow-[0_30px_70px_-30px_#000] transition-[flex-grow] duration-700 ease-out-soft sm:rounded-3xl"
                  >
                    <Image
                      src={paneImage}
                      alt=""
                      fill
                      preload={index === 0}
                      loading={index === 0 ? undefined : "eager"}
                      placeholder="blur"
                      sizes="(min-width: 64rem) 46vw, 92vw"
                      className={`object-cover transition duration-1000 ease-out-soft ${isActive ? "scale-100" : "scale-110 brightness-65 saturate-70 group-hover:brightness-90"}`}
                    />
                    <div className="absolute inset-0 bg-linear-to-t from-ink/90 via-ink/10 to-transparent" />
                    <div
                      className={`absolute inset-0 rounded-[inherit] border transition-colors duration-700 ${isActive ? "border-[color-mix(in_srgb,var(--accent)_75%,transparent)]" : "border-white/20"}`}
                    />

                    <span
                      aria-hidden="true"
                      className={`card-title absolute bottom-5 left-1/2 origin-left -translate-y-1 -rotate-90 text-sm whitespace-nowrap transition-opacity duration-300 sm:text-lg ${isActive ? "opacity-0" : "opacity-100 delay-300"}`}
                    >
                      {name}
                    </span>

                    <button
                      type="button"
                      aria-pressed={isActive}
                      aria-label={t("show", { name })}
                      onClick={() => choose(index)}
                      onPointerEnter={(event) => event.pointerType === "mouse" && setActive(index)}
                      className="absolute inset-0 rounded-[inherit] focus-visible:outline-offset-[-4px]"
                    />

                    {/* Fixed width, so the text does not reflow while the pane opens. */}
                    <div
                      inert={!isActive}
                      className={`pointer-events-none absolute bottom-0 left-0 w-[13.5rem] p-4 transition duration-500 sm:w-[20rem] sm:p-6 ${isActive ? "translate-y-0 opacity-100 delay-300" : "translate-y-3 opacity-0"}`}
                    >
                      <Icon aria-hidden="true" className="size-6 text-accent sm:size-8" />
                      <p className="card-title mt-2 text-lg sm:text-2xl">{name}</p>
                      <p className="text-sm text-white/85 sm:text-base">{text(`${slug}.sector`)}</p>
                      <SiteLink
                        href={href}
                        className="pointer-events-auto mt-2 inline-flex min-h-11 items-center gap-2 font-semibold text-accent underline-offset-4 hover:underline"
                      >
                        {t("open")} <span className="sr-only">{name}</span>
                        <ArrowRight aria-hidden="true" className="size-4" />
                      </SiteLink>
                    </div>

                    {isActive && rotating && (
                      <span
                        key={active}
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-accent"
                        style={{ animation: `pane-progress ${ROTATE_EVERY_MS}ms linear` }}
                      />
                    )}
                  </li>
                );
              })}
            </m.ul>
          </div>

          <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden sm:block">
            <Layer x={x} y={y} depth={70} className="scene3d absolute -top-9 -left-9">
              <div className="[animation:float_6s_ease-in-out_infinite_alternate]">
                <div className="globe">
                  <span /><span /><span /><span /><span />
                </div>
              </div>
            </Layer>
            <Layer x={x} y={y} depth={110} className="scene3d absolute -bottom-12 left-[44%]">
              <div className="[animation:float_7.5s_ease-in-out_infinite_alternate-reverse]">
                <div className="plate" />
              </div>
            </Layer>
            <Layer x={x} y={y} depth={90} className="scene3d absolute -top-7 right-2">
              <div className="[animation:float_5.2s_ease-in-out_infinite_alternate]">
                <div className="cube">
                  <span /><span /><span /><span /><span /><span />
                </div>
              </div>
            </Layer>
          </div>

          {!reduced && (
            <button
              type="button"
              onClick={() => setPlaying((value) => !value)}
              aria-label={playing ? t("pause") : t("play")}
              className="absolute top-3 right-3 z-10 grid size-11 place-items-center rounded-full bg-ink/60 text-white backdrop-blur-md transition hover:bg-ink/85 lg:top-auto lg:-right-1 lg:-bottom-14"
            >
              {playing ? <Pause aria-hidden="true" className="size-4" /> : <Play aria-hidden="true" className="size-4" />}
            </button>
          )}
        </m.div>

        <m.div
          className="glass max-w-[38rem] rounded-3xl p-5 sm:p-7 lg:self-start"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.55, ease: EASE }}
        >
          <p className="text-lg leading-snug font-medium sm:text-xl">
            {t("lead")}
          </p>
          <p className="mt-3 text-muted">
            {t("text")}
          </p>
          <div className="relative mt-5 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href="/#businesses" className="sm:whitespace-nowrap lg:max-xl:!px-5">
              {t("explore")} <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover/btn:translate-x-1" />
            </ButtonLink>
            <ButtonLink href="/contact" variant="glass" className="sm:whitespace-nowrap lg:max-xl:!px-5">
              {t("contact")}
            </ButtonLink>
          </div>
        </m.div>
      </div>

      <SiteLink
        href="/#businesses"
        aria-label={t("scroll")}
        className="absolute bottom-3 left-1/2 hidden h-14 w-11 -translate-x-1/2 place-items-center lg:grid"
      >
        <span aria-hidden="true" className="block h-10 w-px overflow-hidden bg-white/25">
          <span className="block h-full w-full bg-white [animation:scroll-cue_2.2s_ease-in-out_infinite]" />
        </span>
      </SiteLink>
    </section>
  );
}
