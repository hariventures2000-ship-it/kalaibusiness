import { ContactSection } from "@/components/ContactSection";
import { LocationMap } from "@/components/LocationMap";
import { PageHeader } from "@/components/PageHeader";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(
  "Contact",
  "Contact Kalai Agency about travel, eco-friendly plates, or construction. Send an enquiry online or find our details.",
  "/contact",
);

export default function ContactPage() {
  return (
    <>
      <PageHeader title="Let's connect">
        <p>Have a question, need our services, or want to work with us? We&apos;d love to hear from you.</p>
      </PageHeader>
      <ContactSection headless />
      <LocationMap />
    </>
  );
}
