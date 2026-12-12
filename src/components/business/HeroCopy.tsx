import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Business } from "@/data/businesses";
import { ButtonLink } from "../ui/Button";
import { Reveal } from "../ui/Reveal";
import { SiteLink } from "../ui/SiteLink";

/** Text shared by the three division heroes; each one stages it differently. */
export function HeroCopy({ business }: { business: Business }) {
  const { name, heroTitle, heroText, icon: Icon } = business;
  return (
    <Reveal>
      <SiteLink
        href="/"
        className="inline-flex min-h-11 items-center gap-2 text-base text-white/85 underline-offset-4 transition-colors hover:text-white hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> Back to Kalai Agency
      </SiteLink>
      <h1 className="mt-5">
        <span className="card-title flex items-center gap-3 text-xl text-accent sm:text-2xl">
          <Icon aria-hidden="true" className="size-7" /> {name}
        </span>
        <span className="display mt-4 block text-[clamp(2.1rem,min(7.6vw,9.5svh),4.75rem)]">{heroTitle}</span>
      </h1>
      <p className="mt-5 max-w-[42ch] text-lg text-white/90 sm:text-xl">{heroText}</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <ButtonLink href="#enquiry">
          Send an enquiry <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover/btn:translate-x-1" />
        </ButtonLink>
        <ButtonLink href="#services" variant="glass">
          See what we offer
        </ButtonLink>
      </div>
    </Reveal>
  );
}
