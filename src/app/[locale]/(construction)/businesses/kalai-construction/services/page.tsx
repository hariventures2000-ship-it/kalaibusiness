import type { Metadata } from "next";
import { CallToAction } from "@/components/mnm/CallToAction";
import { Heading } from "@/components/mnm/Heading";
import { Icon } from "@/components/mnm/Icon";
import { Photo } from "@/components/mnm/Photo";
import { ProjectGallery } from "@/components/mnm/ProjectGallery";
import { services, stock, strengths } from "@/lib/mnm/content";

export const metadata: Metadata = {
  title: "Services | KALAI CONSTRUCTION",
  description: "Commercial, government, industrial and residential construction, with a gallery of projects by KALAI CONSTRUCTION.",
};

export default function ServicesPage() {
  return (
    <>
      <section className="mnm-page-hero mnm-dark">
        <Photo picture={stock.nightfall} priority decorative />
        <Heading as="h1" now lines={["Our", "services"]} />
      </section>

      <section className="mnm-section mnm-section--tight">
        <Heading lines={["End-to-end", "construction solutions"]} fade />
      </section>
      {services.map((service) => {
        const cut = service.text.indexOf(". ") + 1;
        return (
          <section key={service.id} id={service.id} className="mnm-service">
            <div className="mnm-wedge" data-reveal="">
              <Photo picture={service.picture} decorative sizes="(max-width: 860px) 100vw, 50vw" />
            </div>
            <div>
              <h2>{service.title}</h2>
              <p>{service.text.slice(0, cut)}</p>
              <details className="mnm-fold">
                <summary>
                  Learn more <Icon name="plus" />
                </summary>
                <p>{service.text.slice(cut + 1)}</p>
              </details>
            </div>
          </section>
        );
      })}

      <section className="mnm-section mnm-dark" id="projects">
        <Heading lines={["Our projects"]} ghost="Portfolio" />
        <p className="mnm-lead">Explore our diverse portfolio of completed projects.</p>
        <ProjectGallery />
      </section>

      <section className="mnm-section mnm-section--white">
        <Heading lines={["Building with", "excellence & trust"]} fade />
        <ul className="mnm-strengths" data-reveal="">
          {strengths.map((item) => (
            <li key={item.title}>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <CallToAction title={["Not sure which", "service you", "need?"]} text="Tell us about your project and we'll recommend the right approach." />
    </>
  );
}
