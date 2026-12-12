import type { EnquiryTopic } from "@/lib/enquiry";
import { ContactForm } from "./ContactForm";
import { ContactInfo } from "./ContactInfo";
import { Reveal } from "./ui/Reveal";
import { SectionHeading } from "./ui/SectionHeading";

interface ContactSectionProps {
  title?: string;
  text?: string;
  topic?: EnquiryTopic;
  /** Hides the heading on pages that already introduce the section. */
  headless?: boolean;
}

export function ContactSection({
  title = "Let's connect",
  text = "Have a question, need our services, or want to work with us? We'd love to hear from you.",
  topic,
  headless = false,
}: ContactSectionProps) {
  return (
    <section
      id="contact"
      tabIndex={-1}
      aria-label={headless ? "Contact details and enquiry form" : undefined}
      aria-labelledby={headless ? undefined : "contact-title"}
      className="relative overflow-hidden bg-linear-to-b from-navy to-plum py-20 sm:py-28"
    >
      <div aria-hidden="true" className="orb -bottom-40 -left-40 size-[46rem] opacity-40" />
      <div className="container-page relative grid gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-20">
        <div>
          {!headless && <SectionHeading id="contact-title" title={title} text={text} className="mb-10" />}
          <Reveal>
            <ContactInfo />
          </Reveal>
        </div>
        <Reveal delay={0.1}>
          <ContactForm defaultTopic={topic} />
        </Reveal>
      </div>
    </section>
  );
}
