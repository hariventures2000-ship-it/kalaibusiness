import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import type { CSSProperties } from "react";
import { getBusiness, type BusinessSlug } from "@/data/businesses";
import { requireAccount } from "@/lib/auth";
import { getOfferings, getProjects } from "@/lib/content";
import { getEnquiries } from "@/lib/customer";
import { formatMoney } from "@/lib/money";
import { mediaUrl } from "@/lib/supabase/config";
import { SiteLink } from "../ui/SiteLink";
import { AccountEnquiry } from "./AccountEnquiry";
import { EnquiryHistory } from "./EnquiryHistory";
import { Empty, PageTitle, Panel } from "./Panel";

interface BusinessModuleProps {
  slug: BusinessSlug;
  path: string;
  kind: "enquiry" | "quotation";
}

/** Account page for a business that works through enquiries: what it offers, a form, and past enquiries. */
export async function BusinessModule({ slug, path, kind }: BusinessModuleProps) {
  const { profile } = await requireAccount(path);
  const t = await getTranslations("dashboard");
  const common = await getTranslations("common");
  const business = getBusiness(slug);
  const locale = await getLocale();
  const [offerings, enquiries, projects] = await Promise.all([
    getOfferings(slug), getEnquiries(profile.id, slug), slug === "kalai-construction" ? getProjects() : [],
  ]);

  return (
    <div style={{ "--accent": business.accent } as CSSProperties}>
      <PageTitle
        title={business.name}
        text={t(`cards.${slug}`)}
        action={<SiteLink href={business.href} className="font-semibold text-accent underline-offset-4 hover:underline">{common("exploreName", { name: business.name })}</SiteLink>}
      />
      <div className="grid gap-6">
        <Panel title={t("module.offerings")}>
          {offerings.length === 0 ? <Empty>{t("module.offeringsEmpty")}</Empty> : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {offerings.map(({ id, name, description, priceNote, imagePath, category, sizes, specifications, price, priceUnit, stock }) => (
                <li key={id} className="overflow-hidden rounded-2xl border border-line bg-white/5">
                  {imagePath && (
                    <div className="relative aspect-video">
                      <Image src={mediaUrl(imagePath)} alt={name} fill sizes="(min-width: 64rem) 28rem, 100vw" className="object-cover" />
                    </div>
                  )}
                  <div className="p-5">
                    <h3 className="card-title text-lg">{name}</h3>
                    {(category || stock) && <p className="mt-1 text-[0.95rem] text-cyan">{[category, stock && t(`module.stock.${stock}`)].filter(Boolean).join(" · ")}</p>}
                    {description && <p className="mt-2 whitespace-pre-line text-muted">{description}</p>}
                    {sizes && <p className="mt-2">{t("module.sizes")}: {sizes}</p>}
                    {specifications && <p className="mt-2 whitespace-pre-line text-muted">{specifications}</p>}
                    {price !== null && <p className="mt-3 text-lg font-semibold">{formatMoney(locale, price)}{priceUnit && <span className="text-base font-normal text-muted"> / {priceUnit}</span>}</p>}
                    {priceNote && <p className="mt-3 font-semibold text-accent">{priceNote}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        {projects.length > 0 && (
          <Panel title={t("module.projects")}>
            <ul className="grid gap-4 sm:grid-cols-2">
              {projects.map((project) => (
                <li key={project.id} className="overflow-hidden rounded-2xl border border-line bg-white/5">
                  {project.images[0] && (
                    <div className="relative aspect-video">
                      <Image src={mediaUrl(project.images[0])} alt={project.title} fill sizes="(min-width: 64rem) 28rem, 100vw" className="object-cover" />
                    </div>
                  )}
                  <div className="p-5">
                    <h3 className="card-title text-lg">{project.title}</h3>
                    <p className="mt-1 text-[0.95rem] text-cyan">{[t(`module.projectStatus.${project.status}`), project.category, project.location].filter(Boolean).join(" · ")}</p>
                    {project.description && <p className="mt-2 whitespace-pre-line text-muted">{project.description}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <section>
          <h2 className="card-title mt-3 mb-4 text-xl sm:text-2xl">{t(kind === "quotation" ? "module.quotation" : "module.enquire")}</h2>
          <AccountEnquiry
            defaultTopic={slug}
            kind={kind}
            person={{ name: profile.full_name, email: profile.email ?? "", phone: profile.phone ?? "" }}
          />
        </section>
        <Panel title={t("module.history")}>
          <EnquiryHistory enquiries={enquiries} />
        </Panel>
      </div>
    </div>
  );
}
