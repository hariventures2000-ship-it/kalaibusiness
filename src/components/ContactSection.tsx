import { useTranslations } from "next-intl";
import type { EnquiryTopic } from "@/lib/enquiry";
import { ContactForm } from "./ContactForm";
import { ContactInfo } from "./ContactInfo";
import { Scene } from "./home/Scene";
import { Reveal } from "./ui/Reveal";
import { SectionHeading } from "./ui/SectionHeading";

interface ContactSectionProps {
  topic?: EnquiryTopic;
  /** Hides the heading on pages that already introduce the section. */
  headless?: boolean;
}

export function ContactSection({
  topic,
  headless = false,
}: ContactSectionProps) {
  const t = useTranslations("contact");
  return (
    <section
      id="contact"
      data-scene=""
      tabIndex={-1}
      aria-label={headless ? t("label") : undefined}
      aria-labelledby={headless ? undefined : "contact-title"}
      className="scene relative overflow-hidden bg-linear-to-b from-navy to-plum py-20 sm:py-28"
    >
      <div aria-hidden="true" className="orb -bottom-40 -left-40 size-[46rem] opacity-40" />
      <Scene>
        <div className="container-page relative grid gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-20">
          <div>
            {!headless && <SectionHeading id="contact-title" title={t("title")} text={t("text")} className="mb-10" />}
            <Reveal>
              <ContactInfo />
            </Reveal>
          </div>
          <Reveal from="right" delay={0.1}>
            <ContactForm defaultTopic={topic} />
          </Reveal>
        </div>
      </Scene>
    </section>
  );
}
