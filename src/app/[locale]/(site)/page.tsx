import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { About } from "@/components/About";
import { Businesses } from "@/components/Businesses";
import { CallToAction } from "@/components/CallToAction";
import { ContactSection } from "@/components/ContactSection";
import { Hero } from "@/components/Hero";
import { SceneDivider } from "@/components/home/SceneDivider";
import { SceneIndicator } from "@/components/home/SceneIndicator";
import { SceneSnap } from "@/components/home/SceneSnap";
import { LocationMap } from "@/components/LocationMap";
import { Testimonials } from "@/components/Testimonials";
import { WhyChooseUs } from "@/components/WhyChooseUs";
import type { Locale } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo";

// The theme's colours, so the dividers follow the light and dark switch.
const INK = "var(--color-ink)";
const NAVY = "var(--color-navy)";
const PLUM = "var(--color-plum)";
const MIST = "#f0f0fa";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { ...pageMetadata(locale, t("homeTitle"), t("homeDescription"), "/"), title: { absolute: t("homeTitle") } };
}

export default function HomePage() {
  return (
    <div data-scenes="">
      <Hero />
      <Businesses />
      <SceneDivider from={INK} to={MIST} />
      <WhyChooseUs />
      <SceneDivider from={MIST} to={NAVY} />
      <About />
      <Testimonials />
      <ContactSection />
      <SceneDivider from={PLUM} to={MIST} />
      <LocationMap />
      <SceneDivider from={MIST} to={INK} />
      <CallToAction />
      <SceneIndicator />
      <SceneSnap />
    </div>
  );
}
