import type { Metadata } from "next";
import { CallToAction } from "@/components/mnm/CallToAction";
import { EnquiryForm } from "@/components/mnm/EnquiryForm";
import { Heading } from "@/components/mnm/Heading";
import { Icon } from "@/components/mnm/Icon";
import { OfficeMap } from "@/components/mnm/OfficeMap";
import { Photo } from "@/components/mnm/Photo";
import { company, faqs, stock } from "@/lib/mnm/content";
import { getConstructionPerson } from "@/lib/mnm/person";

export const metadata: Metadata = {
  title: "Contact | KALAI CONSTRUCTION",
  description: "Request a free consultation with KALAI CONSTRUCTION by form, phone, email or WhatsApp.",
};

export default async function ContactPage() {
  const person = await getConstructionPerson();
  return (
    <>
      <section className="mnm-page-hero mnm-page-hero--light">
        <Photo picture={stock.pier} priority decorative />
        <Heading as="h1" now lines={["Get in", "touch"]} />
      </section>

      <section className="mnm-section mnm-section--white mnm-split mnm-split--top">
        <div>
          <Heading lines={["We'd love to", "hear about", "your project"]} />
          <dl className="mnm-details">
            <div>
              <dt>Location</dt>
              <dd>
                <a href={company.mapsHref} target="_blank" rel="noopener noreferrer">
                  {company.address}
                </a>
              </dd>
            </div>
            <div>
              <dt>Phone &amp; WhatsApp</dt>
              <dd>
                <a href={company.phoneHref}>{company.phone}</a> ·{" "}
                <a href={company.whatsappHref} target="_blank" rel="noopener noreferrer">
                  Chat on WhatsApp
                </a>
              </dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>
                <a href={`mailto:${company.email}`}>{company.email}</a>
              </dd>
            </div>
            <div>
              <dt>Website</dt>
              <dd>
                <a href={company.websiteHref} target="_blank" rel="noopener noreferrer">
                  {company.website}
                </a>
              </dd>
            </div>
          </dl>
        </div>
        <div id="enquiry-form" className="mnm-form-card">
          <h2>Request a free consultation</h2>
          <EnquiryForm person={person} />
        </div>
      </section>

      <OfficeMap />

      <section className="mnm-section">
        <Heading lines={["Frequently asked", "questions"]} />
        <div className="mnm-faqs">
          {faqs.map((faq) => (
            <details key={faq.question} className="mnm-faq">
              <summary>
                {faq.question}
                <Icon name="plus" />
              </summary>
              <p>{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <CallToAction title={["Prefer to", "talk directly?"]} text="Call or message us on WhatsApp — we're happy to answer quick questions." />
    </>
  );
}
