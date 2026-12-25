import type { Metadata } from "next";
import { Heading } from "@/components/mnm/Heading";

export const metadata: Metadata = {
  title: "Photo Credits | KALAI CONSTRUCTION",
  description: "Attribution and licences for stock photographs used on the KALAI CONSTRUCTION website.",
};

const credits = [
  {
    place: "About section (Tower crane)",
    file: "hook-crane.webp",
    author: "Lee Ann Ratledge",
    license: "CC BY",
    url: "https://commons.wikimedia.org/wiki/Special:Redirect/page/149540377",
  },
  {
    place: "Home banner (Concrete foundation site)",
    file: "rebar-site.webp",
    author: "SparkFun Electronics from Boulder, USA",
    license: "CC BY",
    url: "https://commons.wikimedia.org/w/index.php?curid=67119979",
  },
  {
    place: "Why choose us (Modern facade)",
    file: "canopy-modern.webp",
    author: "Dmitri Popov (dmpop)",
    license: "CC0",
    url: "https://commons.wikimedia.org/wiki/File:Building_edge_and_blue_sky_(Unsplash).jpg",
  },
  {
    place: "Contact banner (Modern building)",
    file: "contact-building.webp",
    author: "Scott Webb (scottwebb)",
    license: "CC0",
    url: "https://commons.wikimedia.org/wiki/File:Modern_facade_under_blue_sky_(Unsplash).jpg",
  },
  {
    place: "Services — Industrial Facilities",
    file: "trusses-warehouse.webp",
    author: "Trougnouf",
    license: "CC BY 4.0",
    url: "https://commons.wikimedia.org/wiki/File:IKEA_Anderlecht_self-serve_warehouse_(DSCF3734).jpg",
  },
];

export default function PhotoCreditsPage() {
  return (
    <section className="mnm-section mnm-section--white">
      <Heading as="h1" now lines={["Photo", "credits"]} />
      <p className="mnm-lead" style={{ color: "var(--muted)", maxWidth: 620 }}>
        Stock photographs used for mood and illustration across the site. Project gallery images show construction portfolio work for KALAI CONSTRUCTION.
      </p>
      <dl className="mnm-details" style={{ maxWidth: 820 }}>
        {credits.map((c) => (
          <div key={c.file}>
            <dt>{c.place}</dt>
            <dd>
              Photo by {c.author} ({c.license}) —{" "}
              <a href={c.url} target="_blank" rel="noopener noreferrer">
                Source
              </a>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
