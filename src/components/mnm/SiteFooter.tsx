import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { CreatedBy } from "@/components/ui/CreatedBy";
import { BASE_PATH, company, nav, services } from "@/lib/mnm/content";
import { businessHome } from "@/lib/mnm/person";
import { Socials } from "./Socials";

export function SiteFooter({ signedIn }: { signedIn: boolean }) {
  const home = businessHome(signedIn);
  return (
    <footer className="mnm-footer">
      <div className="mnm-footer-brand">
        <div className="mnm-footer-logo">
          <Image src="/mnm/kalai-construction-emblem-light.png" alt="KALAI CONSTRUCTION" width={305} height={196} />
          <span>{company.name}</span>
        </div>
        <strong>{company.brandLine}</strong>
        <p>{company.footerLine}</p>
        <Socials />
      </div>
      <nav aria-label="Quick links">
        <h2>Quick links</h2>
        {nav.map((item) => (
          <Link key={item.href} href={item.href === "/" ? home : item.href}>
            {item.label}
          </Link>
        ))}
      </nav>
      <nav aria-label="Our services">
        <h2>Our services</h2>
        {services.map((service) => (
          <Link key={service.id} href={`${BASE_PATH}/services#${service.id}`}>
            {service.title}
          </Link>
        ))}
      </nav>
      <div>
        <h2>Contact us</h2>
        <a href={company.mapsHref} target="_blank" rel="noopener noreferrer">
          {company.address}
        </a>
        <a href={company.phoneHref}>{company.phone}</a>
        <a href={company.whatsappHref} target="_blank" rel="noopener noreferrer">
          WhatsApp {company.phone}
        </a>
        <a href={`mailto:${company.email}`}>{company.email}</a>
        <a href={company.websiteHref} target="_blank" rel="noopener noreferrer">
          {company.website}
        </a>
      </div>
      <p className="mnm-legal">
        © 2026 KALAI CONSTRUCTION. All rights reserved. · <Link href={`${BASE_PATH}/photo-credits`}>Photo credits</Link> ·{" "}
        <Link href={home}>{signedIn ? "Back to my dashboard" : "Back to Kalai Business"}</Link>
      </p>
      <CreatedBy label="Created by" className="mnm-legal justify-center" />
    </footer>
  );
}
