import { About } from "@/components/About";
import { Businesses } from "@/components/Businesses";
import { CallToAction } from "@/components/CallToAction";
import { PageHeader } from "@/components/PageHeader";
import { WhyChooseUs } from "@/components/WhyChooseUs";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(
  "About Us",
  "Meet Kalai Agency, a multi-business organization in travel, eco-friendly plates, and construction. Read our mission and vision.",
  "/about",
);

export default function AboutPage() {
  return (
    <>
      <PageHeader title="About Kalai Agency">
        <p>One organization, three businesses, and a shared commitment to the people we serve.</p>
      </PageHeader>
      <About standalone />
      <WhyChooseUs />
      <Businesses title="Our three divisions" text="Each has its own craft. All of them answer to the same standards." />
      <CallToAction />
    </>
  );
}
