import { LegalPage, type LegalSection } from "@/components/LegalPage";
import { SiteLink } from "@/components/ui/SiteLink";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(
  "Privacy Policy",
  "How Kalai Agency collects, uses, and protects the details you share through this website.",
  "/privacy-policy",
);

const sections: LegalSection[] = [
  {
    title: "Who we are",
    body: (
      <p>
        This website is run by Kalai Agency, which operates Kalai Travels, Kalai Eco Plates, and Kalai Construction. In this
        policy, “we” means Kalai Agency and its three divisions.
      </p>
    ),
  },
  {
    title: "What we collect",
    body: (
      <>
        <p>When you send an enquiry, we receive the details you enter in the form:</p>
        <ul>
          <li>your name, email address, and phone number</li>
          <li>the business your enquiry is about</li>
          <li>your subject and message</li>
        </ul>
        <p>
          Our server also uses your IP address for a short time to limit repeated submissions and protect the form from abuse.
          We do not ask for payment details on this website, so please do not include them in a message.
        </p>
      </>
    ),
  },
  {
    title: "How we use it",
    body: (
      <p>
        We use your details to answer your enquiry and to provide the services you ask about. We do not sell them, and we do not
        add you to a marketing list because you sent an enquiry.
      </p>
    ),
  },
  {
    title: "Who can see it",
    body: (
      <p>
        Enquiries are delivered by email and read by the team responsible. Our hosting and email providers process this
        information on our behalf. We may also disclose it where the law requires us to.
      </p>
    ),
  },
  {
    title: "Cookies and Google Maps",
    body: (
      <p>
        This website does not set advertising or analytics cookies. Pages with a map load it from Google, which receives your IP
        address and may set its own cookies under Google&apos;s{" "}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">privacy policy</a>.
      </p>
    ),
  },
  {
    title: "How long we keep it",
    body: (
      <p>
        We keep enquiries for as long as we need them to respond, to provide the service, and to meet legal or accounting duties.
        After that they are deleted.
      </p>
    ),
  },
  {
    title: "Your choices",
    body: (
      <p>
        You can ask us for a copy of your details, or ask us to correct or delete them. Send your request through our{" "}
        <SiteLink href="/contact">contact page</SiteLink> and we will confirm once it is done.
      </p>
    ),
  },
];

export default function PrivacyPolicyPage() {
  return <LegalPage title="Privacy Policy" updated="12 December 2026" sections={sections} />;
}
