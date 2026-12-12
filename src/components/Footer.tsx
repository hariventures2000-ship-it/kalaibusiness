import type { ReactNode } from "react";
import { businesses } from "@/data/businesses";
import { company, directionsHref, mailHref, telHref } from "@/data/company";
import { footerLinks } from "@/data/navigation";
import { Logo } from "./ui/Logo";
import { Reveal } from "./ui/Reveal";
import { SiteLink } from "./ui/SiteLink";

// Simplified brand glyphs; the icon library does not include company logos.
const socialIcons: { key: keyof typeof company.social; label: string; path: string }[] = [
  { key: "facebook", label: "Facebook", path: "M14 8.5V6.8c0-.8.5-1 .9-1H17V2.2L14.1 2C11 2 10 4.2 10 6v2.5H7.5V12H10v10h4V12h2.7l.5-3.5z" },
  { key: "instagram", label: "Instagram", path: "M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3zm5 3.2a4.8 4.8 0 1 1 0 9.6 4.8 4.8 0 0 1 0-9.6m0 2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6m5-3.4a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4" },
  { key: "linkedin", label: "LinkedIn", path: "M4.9 3a2 2 0 1 1 0 4.1 2 2 0 0 1 0-4.1M3.2 8.8h3.5V21H3.2zm5.7 0h3.3v1.7c.5-.9 1.7-2 3.6-2 3.8 0 4.5 2.4 4.5 5.6V21h-3.5v-6.1c0-1.5 0-3.3-2-3.3s-2.4 1.6-2.4 3.2V21H8.9z" },
  { key: "youtube", label: "YouTube", path: "M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8M10 15V9l5.2 3z" },
];

const linkClass = "inline-block py-1.5 text-muted transition-colors hover:text-white";

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="card-title text-lg">{title}</h2>
      <ul className="mt-3">{children}</ul>
    </div>
  );
}

function ContactItem({ label, value, href }: { label: string; value: string | null; href?: string | null }) {
  const external = href?.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {};
  return (
    <li className="py-1.5 text-muted [overflow-wrap:anywhere]">
      {value && href ? (
        <a href={href} {...external} className="transition-colors hover:text-white">
          {value}
        </a>
      ) : (
        (value ?? <span className="italic">{label} to be added</span>)
      )}
    </li>
  );
}

export function Footer() {
  return (
    <footer className="relative overflow-hidden bg-ink pb-6">
      <div aria-hidden="true" className="orb -bottom-72 left-1/4 size-[46rem] opacity-30" />
      <div className="container-page">
        <Reveal className="glass rounded-[2rem] p-7 sm:p-10 lg:p-12">
          <div className="relative grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_0.9fr_1.2fr]">
            <div>
              <SiteLink href="/" aria-label="Kalai Agency, home" className="inline-block">
                <Logo />
              </SiteLink>
              <p className="mt-4 max-w-[34ch] text-muted">
                Bringing together travel, eco-friendly products, and construction services under one trusted business group.
              </p>
              <ul aria-label="Social media" className="mt-5 flex gap-2.5">
                {socialIcons.map(({ key, label, path }) => {
                  const href = company.social[key];
                  const icon = (
                    <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
                      <path fillRule="evenodd" d={path} />
                    </svg>
                  );
                  const box = "grid size-11 place-items-center rounded-xl border border-line";
                  return (
                    <li key={key}>
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Kalai Agency on ${label}`}
                          className={`${box} bg-[var(--glass)] transition hover:-translate-y-0.5 hover:border-accent hover:text-accent`}
                        >
                          {icon}
                        </a>
                      ) : (
                        <span title={`${label} link to be added`} className={`${box} border-dashed text-muted/60`}>
                          {icon}
                          <span className="sr-only">{label} link to be added</span>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            <nav aria-label="Businesses">
              <Column title="Our Businesses">
                {businesses.map(({ slug, href, name }) => (
                  <li key={slug}>
                    <SiteLink href={href} className={linkClass}>{name}</SiteLink>
                  </li>
                ))}
              </Column>
            </nav>

            <nav aria-label="Footer">
              <Column title="Quick Links">
                {footerLinks.map(({ href, label }) => (
                  <li key={label}>
                    <SiteLink href={href} className={linkClass}>{label}</SiteLink>
                  </li>
                ))}
              </Column>
            </nav>

            <Column title="Contact Details">
              <ContactItem label="Phone" value={company.phone} href={telHref} />
              <ContactItem label="Email" value={company.email} href={mailHref} />
              <ContactItem label="Address" value={company.address} />
              <li>
                {directionsHref ? (
                  <a href={directionsHref} target="_blank" rel="noopener noreferrer" className={linkClass}>
                    View on Google Maps
                  </a>
                ) : (
                  <SiteLink href="/contact#location" className={linkClass}>Our location</SiteLink>
                )}
              </li>
            </Column>
          </div>
        </Reveal>

        <div className="relative mt-6 flex flex-col items-center justify-between gap-2 text-center text-base text-muted sm:flex-row">
          <p>© 2026 Kalai Agency. All Rights Reserved.</p>
          <ul className="flex flex-wrap justify-center gap-x-6">
            <li><SiteLink href="/privacy-policy" className={linkClass}>Privacy Policy</SiteLink></li>
            <li><SiteLink href="/terms" className={linkClass}>Terms &amp; Conditions</SiteLink></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
