import { LegalPage, type LegalSection } from "@/components/LegalPage";
import { SiteLink } from "@/components/ui/SiteLink";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(
  "Terms & Conditions",
  "The terms that apply when you use the Kalai Agency website and send us an enquiry.",
  "/terms",
);

const sections: LegalSection[] = [
  {
    title: "Using this website",
    body: (
      <p>
        These terms apply to this website, run by Kalai Agency for its divisions Kalai Travels, Kalai Eco Plates, and Kalai
        Construction. By using the site you agree to them. If you do not agree, please do not use the site.
      </p>
    ),
  },
  {
    title: "Information on the site",
    body: (
      <p>
        We describe our services in general terms and try to keep the content accurate and current. Photographs illustrate the
        kind of work each division does and may not show our own projects, vehicles, or products. Please confirm details with us
        before relying on them.
      </p>
    ),
  },
  {
    title: "Enquiries and agreements",
    body: (
      <p>
        Sending an enquiry does not create a booking, order, or contract. Prices, dates, quantities, scope, cancellation, and
        payment are agreed separately in writing with the division concerned, and those terms apply to that work.
      </p>
    ),
  },
  {
    title: "Acceptable use",
    body: (
      <>
        <p>When using this website, please do not:</p>
        <ul>
          <li>send false, unlawful, or abusive messages</li>
          <li>attempt to disrupt the site or gain access to its systems</li>
          <li>use automated tools to submit the enquiry form</li>
        </ul>
      </>
    ),
  },
  {
    title: "Content and branding",
    body: (
      <p>
        The Kalai Agency name, logo, and text on this site belong to Kalai Agency. Photographs belong to their respective owners
        and are used under licence. Please ask before reusing any of it.
      </p>
    ),
  },
  {
    title: "Links to other services",
    body: (
      <p>
        The site links to services we do not control, such as Google Maps and WhatsApp. Their own terms and privacy policies
        apply when you use them.
      </p>
    ),
  },
  {
    title: "Liability",
    body: (
      <p>
        The site is provided as it is, and we cannot promise it will always be available or free of errors. As far as the law
        allows, we are not responsible for losses that result from relying on the website alone. Nothing here limits rights you
        have by law.
      </p>
    ),
  },
  {
    title: "Changes and questions",
    body: (
      <p>
        We may update these terms, and the date at the top shows the latest version. If anything is unclear, reach us through our{" "}
        <SiteLink href="/contact">contact page</SiteLink>.
      </p>
    ),
  },
];

export default function TermsPage() {
  return <LegalPage title="Terms & Conditions" updated="12 December 2026" sections={sections} />;
}
