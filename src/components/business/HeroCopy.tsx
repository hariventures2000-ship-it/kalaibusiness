import { ArrowLeft, ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Business } from "@/data/businesses";
import { ButtonLink } from "../ui/Button";
import { Reveal } from "../ui/Reveal";
import { SiteLink } from "../ui/SiteLink";

/** Text shared by the three division heroes; each one stages it differently. */
export function HeroCopy({ business }: { business: Business }) {
  const t = useTranslations("business");
  const { slug, name, icon: Icon } = business;
  const isTravels = slug === "kalai-travels";
  return (
    <Reveal>
      <SiteLink
        href="/"
        className="inline-flex min-h-11 items-center gap-2 text-base text-white/85 underline-offset-4 transition-colors hover:text-white hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> {t("back")}
      </SiteLink>
      <h1 className="mt-5">
        <span className="card-title flex items-center gap-3 text-xl text-accent sm:text-2xl">
          <Icon aria-hidden="true" className="size-7" /> {name}
        </span>
        <span className="display mt-4 block text-[clamp(2.1rem,min(7.6vw,9.5svh),4.75rem)] lang-ta:text-[clamp(1.8rem,min(5.4vw,7.5svh),3.4rem)]">{t(`${slug}.heroTitle`)}</span>
      </h1>
      <p className="mt-5 max-w-[42ch] text-lg text-white/90 sm:text-xl">{t(`${slug}.heroText`)}</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <ButtonLink href={isTravels ? "/dashboard/travels/book" : "#enquiry"}>
          {t(isTravels ? "bookVehicle" : "enquire")} <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover/btn:translate-x-1" />
        </ButtonLink>
        <ButtonLink href="#services" variant="glass">
          {t("offer")}
        </ButtonLink>
      </div>
    </Reveal>
  );
}
