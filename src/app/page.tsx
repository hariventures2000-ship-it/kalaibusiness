import type { Metadata } from "next";
import { About } from "@/components/About";
import { Businesses } from "@/components/Businesses";
import { CallToAction } from "@/components/CallToAction";
import { ContactSection } from "@/components/ContactSection";
import { Hero } from "@/components/Hero";
import { LocationMap } from "@/components/LocationMap";
import { Testimonials } from "@/components/Testimonials";
import { WhyChooseUs } from "@/components/WhyChooseUs";
import { pageMetadata } from "@/lib/seo";

const title = "Kalai Agency | Travel, Eco Plates & Construction";

export const metadata: Metadata = {
  ...pageMetadata(
    title,
    "Three businesses, one vision. Kalai Agency brings together Kalai Travels, Kalai Eco Plates, and Kalai Construction under one trusted name.",
    "/",
  ),
  title: { absolute: title },
};

export default function HomePage() {
  return (
    <>
      <Hero />
      <Businesses />
      <WhyChooseUs />
      <About />
      <Testimonials />
      <ContactSection />
      <LocationMap />
      <CallToAction />
    </>
  );
}
