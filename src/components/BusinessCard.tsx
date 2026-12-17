import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import type { CSSProperties } from "react";
import type { Business } from "@/data/businesses";
import { SiteLink } from "./ui/SiteLink";
import { Tilt } from "./ui/Tilt";

export function BusinessCard({ business }: { business: Business }) {
  const t = useTranslations();
  const { slug, name, href, icon: Icon, accent, cardImage } = business;
  return (
    <Tilt className="h-full">
      <article
        style={{ "--accent": accent } as CSSProperties}
        className="group relative flex h-full min-h-[34rem] flex-col justify-end overflow-hidden rounded-[2rem] p-3 shadow-[0_40px_80px_-40px_#000] sm:min-h-[38rem] lg:min-h-[clamp(30rem,64svh,42rem)]"
      >
        <Image
          src={cardImage}
          alt=""
          fill
          placeholder="blur"
          sizes="(min-width: 64rem) 34vw, (min-width: 48rem) 50vw, 100vw"
          className="object-cover transition-transform duration-1000 ease-out-soft group-hover:scale-108"
        />
        <div aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-ink/85 via-ink/15 to-ink/10" />

        <div className="glass glass-glow rounded-3xl !bg-navy/60 p-6">
          <span className="grid size-13 place-items-center rounded-2xl bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] text-accent transition-transform duration-500 ease-out-soft group-hover:-translate-y-1 group-hover:-rotate-6">
            <Icon aria-hidden="true" className="size-6" />
          </span>
          <h3 className="card-title mt-4 text-2xl">{name}</h3>
          <p className="mt-2 text-base leading-relaxed text-[#d5d8ea]">{t(`business.${slug}.description`)}</p>
          {/* The link stretches over the whole card. */}
          <SiteLink
            href={href}
            className="mt-5 inline-flex min-h-11 items-center gap-2.5 font-semibold text-accent after:absolute after:-inset-x-3 after:-top-[40rem] after:-bottom-3"
          >
            {t("common.exploreName", { name })}
            <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-300 group-hover:translate-x-1.5" />
          </SiteLink>
        </div>
      </article>
    </Tilt>
  );
}
