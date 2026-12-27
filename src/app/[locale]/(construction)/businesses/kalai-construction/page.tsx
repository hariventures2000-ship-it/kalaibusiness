import type { Metadata } from "next";
import Image from "next/image";
import { Button } from "@/components/mnm/Button";
import { CallToAction } from "@/components/mnm/CallToAction";
import { Heading } from "@/components/mnm/Heading";
import { HeroSlider } from "@/components/mnm/HeroSlider";
import { Icon } from "@/components/mnm/Icon";
import { Photo } from "@/components/mnm/Photo";
import { ScrollIntro } from "@/components/mnm/ScrollIntro";
import { ServiceCards } from "@/components/mnm/ServiceCards";
import { Voices } from "@/components/mnm/Voices";
import { about, BASE_PATH, clients, highlights, reasons, stats, stock } from "@/lib/mnm/content";

export const metadata: Metadata = {
  title: "KALAI CONSTRUCTION | Built on trust. Made to last.",
  description: "KALAI CONSTRUCTION — Civil, commercial, industrial, and residential construction. Built on trust. Made to last.",
};

export default function KalaiConstructionHomePage() {
  return (
    <>
      <link
        rel="preload"
        as="fetch"
        href="/mnm/kalai-scroll-intro/frames/0001.webp?v=11"
        crossOrigin="anonymous"
        fetchPriority="high"
        media="(orientation: landscape)"
      />
      <link
        rel="preload"
        as="fetch"
        href="/mnm/kalai-scroll-intro/frames-mobile/0001.webp?v=11"
        crossOrigin="anonymous"
        fetchPriority="high"
        media="(orientation: portrait)"
      />
      <ScrollIntro />
      <HeroSlider />

      <section className="mnm-about mnm-dark">
        <div className="mnm-about-photo" data-reveal="">
          <Photo picture={stock.hook} decorative sizes="(max-width: 860px) 130vw, 75vw" />
        </div>
        <div className="mnm-about-copy">
          <Heading lines={about.title} fade />
          <p>{about.text}</p>
          <Button href={`${BASE_PATH}/services`} kind="line">
            Read More
          </Button>
        </div>
        <dl className="mnm-stats" data-reveal="">
          {stats.map((stat) => (
            <div key={stat.label}>
              <dt>{stat.label}</dt>
              <dd>
                <span data-count={stat.value}>{stat.value}</span>+
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mnm-section">
        <Heading lines={["What we do"]} ghost="Services" />
        <ServiceCards />
      </section>

      <section className="mnm-why">
        <div className="mnm-wedge" data-reveal="">
          <Photo picture={stock.canopy} decorative sizes="(max-width: 860px) 100vw, 45vw" />
        </div>
        <div>
          <Heading lines={["Why choose us?"]} />
          <ul className="mnm-reasons" data-reveal="">
            {reasons.map((reason, index) => (
              <li key={reason} style={{ "--i": index } as React.CSSProperties}>
                {reason}
                <Icon name="check" size={22} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mnm-section mnm-dark">
        <Heading lines={["Our highlights"]} />
        <div className="mnm-highlights" data-reveal="">
          {highlights.map((item) => (
            <article key={item.amount}>
              <strong>{item.amount}</strong>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mnm-section mnm-section--white mnm-split">
        <div>
          <Heading lines={["Our clients"]} />
          <p>Trusted by leading government organizations and institutions for quality construction and infrastructure projects.</p>
        </div>
        <ul className="mnm-clients" data-reveal="">
          {clients.map((client, index) => (
            <li key={client.logo} title={client.name} style={{ "--i": index } as React.CSSProperties}>
              <Image src={`/mnm/clients/${client.logo}.webp`} alt={client.name} width={270} height={250} loading="lazy" />
              <span aria-hidden="true">{client.short}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mnm-section mnm-split">
        <div>
          <Heading lines={["What our", "clients say"]} />
          <p>Trusted by homeowners, businesses, and organizations for quality construction, reliable execution, and timely delivery.</p>
        </div>
        <Voices />
      </section>

      <CallToAction title={["Ready to build", "your dream", "project?"]} text="Let's discuss your project — get a free consultation today." />
    </>
  );
}
