import { ArrowLeft, ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { businesses, getBusiness, type BusinessSlug, type TitledText } from "@/data/businesses";
import { ContactForm } from "../ContactForm";
import { ContactInfo } from "../ContactInfo";
import { BusinessReviews } from "../Testimonials";
import { ButtonLink } from "../ui/Button";
import { Parallax } from "../ui/Parallax";
import { Reveal } from "../ui/Reveal";
import { SectionHeading } from "../ui/SectionHeading";
import { SiteLink } from "../ui/SiteLink";
import { Gallery } from "./Gallery";

/** Everything below the hero on a division page. The hero itself is unique to each division. */
export function BusinessPage({ slug, hero }: { slug: BusinessSlug; hero: ReactNode }) {
  const t = useTranslations("business");
  const text = useTranslations(`business.${slug}`);
  const business = getBusiness(slug);
  const services = text.raw("services") as TitledText[];
  const reasons = text.raw("why") as TitledText[];
  const others = businesses.filter((item) => item.slug !== slug);

  return (
    <div style={{ "--accent": business.accent, "--accent-deep": business.accentDeep } as CSSProperties}>
      {hero}

      <section aria-labelledby="intro-title" className="overflow-hidden bg-navy py-20 sm:py-28">
        <div className="container-page grid grid-cols-[minmax(0,1fr)] items-center gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20">
          <Reveal from="left" className="overflow-hidden rounded-[2rem]">
            <Parallax distance={26}>
              <div className="relative -my-8 aspect-[4/3.8]">
                <Image
                  src={business.introImage}
                  alt={text("introAlt")}
                  fill
                  placeholder="blur"
                  sizes="(min-width: 64rem) 36rem, 100vw"
                  className="object-cover"
                />
              </div>
            </Parallax>
          </Reveal>
          <Reveal>
            <h2 id="intro-title" className="display text-[clamp(1.7rem,1.1rem+2.4vw,3rem)] lang-ta:text-[clamp(1.3rem,0.9rem+1.9vw,2.4rem)]">{text("introTitle")}</h2>
            <p className="mt-6 text-xl leading-snug font-medium">{text("description")}</p>
            {(text.raw("intro") as string[]).map((paragraph) => (
              <p key={paragraph} className="mt-4 text-lg text-muted">{paragraph}</p>
            ))}
          </Reveal>
        </div>
      </section>

      <section id="services" tabIndex={-1} aria-labelledby="services-title" className="on-light relative overflow-hidden py-20 sm:py-28">
        <div aria-hidden="true" className="orb -top-40 right-[-8%] size-[44rem] opacity-40 [--orb:var(--accent)]" />
        <div className="container-page relative">
          <SectionHeading id="services-title" title={text("servicesTitle")} />
          <ul className="mt-12 grid gap-4 sm:grid-cols-2 sm:gap-5">
            {services.map(({ title, text: detail }, index) => {
              const Icon = business.serviceIcons[index];
              return (
                <Reveal key={title} as="li" delay={(index % 2) * 0.1}>
                  <div className="glass glass-glow group flex h-full flex-col gap-5 rounded-3xl p-6 sm:flex-row sm:p-8">
                    <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[var(--accent-deep)] text-white transition-transform duration-500 ease-out-soft group-hover:-rotate-6">
                      <Icon aria-hidden="true" strokeWidth={1.7} className="size-7" />
                    </span>
                    <div>
                      <h3 className="card-title text-xl sm:text-2xl">{title}</h3>
                      <p className="mt-2 text-lg text-muted">{detail}</p>
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </ul>
        </div>
      </section>

      <section aria-labelledby="gallery-title" className="bg-ink py-20 sm:py-28">
        <div className="container-page">
          <SectionHeading
            id="gallery-title"
            title={t("galleryTitle")}
            text={t("galleryText")}
            className="mb-12"
          />
          <Gallery slug={slug} />
        </div>
      </section>

      <section aria-labelledby="why-business-title" className="relative overflow-hidden bg-linear-to-b from-ink to-navy pb-20 sm:pb-28">
        <div className="container-page grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <SectionHeading id="why-business-title" title={text("whyTitle")} />
          <ul>
            {reasons.map(({ title, text: detail }, index) => {
              const Icon = business.whyIcons[index];
              return (
                <Reveal key={title} as="li" delay={index * 0.08} className="flex gap-5 border-t border-line py-7 last:border-b sm:gap-7">
                  <Icon aria-hidden="true" strokeWidth={1.6} className="mt-0.5 size-9 shrink-0 text-accent" />
                  <div>
                    <h3 className="card-title text-xl sm:text-2xl">{title}</h3>
                    <p className="mt-1.5 text-lg text-muted">{detail}</p>
                  </div>
                </Reveal>
              );
            })}
          </ul>
        </div>
      </section>

      <BusinessReviews slug={slug} />

      <section
        id="enquiry"
        tabIndex={-1}
        aria-labelledby="enquiry-title"
        className="relative overflow-hidden bg-linear-to-b from-navy to-plum py-20 sm:py-28"
      >
        <div aria-hidden="true" className="orb -bottom-40 -left-40 size-[46rem] opacity-20 [--orb:var(--accent)]" />
        <div className="container-page relative grid gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-20">
          <div>
            <SectionHeading id="enquiry-title" title={text("enquiryTitle")} text={text("enquiryText")} className="mb-10" />
            <Reveal>
              <ContactInfo />
            </Reveal>
          </div>
          <Reveal delay={0.1}>
            <ContactForm defaultTopic={slug} />
          </Reveal>
        </div>
      </section>

      <section aria-labelledby="others-title" className="bg-ink py-16 sm:py-24">
        <div className="container-page">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <h2 id="others-title" className="card-title text-2xl sm:text-3xl">{t("others")}</h2>
            <ButtonLink href="/" variant="glass">
              <ArrowLeft aria-hidden="true" className="size-4" /> {t("back")}
            </ButtonLink>
          </div>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {others.map(({ slug: key, href, name, accent, cardImage }) => (
              <li key={key} style={{ "--accent": accent } as CSSProperties}>
                <SiteLink href={href} className="group relative flex min-h-52 items-end overflow-hidden rounded-3xl p-6">
                  <Image
                    src={cardImage}
                    alt=""
                    fill
                    placeholder="blur"
                    sizes="(min-width: 40rem) 40rem, 100vw"
                    className="object-cover transition-transform duration-1000 ease-out-soft group-hover:scale-106"
                  />
                  <span aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-ink/95 to-ink/20" />
                  <span className="relative flex w-full items-end justify-between gap-4">
                    <span>
                      <span className="card-title block text-2xl">{name}</span>
                      <span className="text-[#d5d8ea]">{t(`${key}.sector`)}</span>
                    </span>
                    <ArrowRight aria-hidden="true" className="size-6 text-accent transition-transform duration-300 group-hover:translate-x-1.5" />
                  </span>
                </SiteLink>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
