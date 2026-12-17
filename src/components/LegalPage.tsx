import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { PageHeader } from "./PageHeader";
import { SiteLink } from "./ui/SiteLink";

interface LegalSection {
  title: string;
  body: string[];
  list?: string[];
  after?: string[];
}

/** Turns the <contact> and <google> markers in the dictionaries into links. */
function withLinks(text: string): ReactNode {
  return text.split(/(<contact>.*?<\/contact>|<google>.*?<\/google>)/).map((part, index) => {
    const label = part.replace(/<[^>]+>/g, "");
    if (part.startsWith("<contact>")) return <SiteLink key={index} href="/contact">{label}</SiteLink>;
    if (part.startsWith("<google>"))
      return <a key={index} href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">{label}</a>;
    return part;
  });
}

export function LegalPage({ document }: { document: "privacy" | "terms" }) {
  const t = useTranslations("legal");
  const sections = t.raw(document) as LegalSection[];
  return (
    <>
      <PageHeader title={t(`${document}Title`)}>
        <p>{t("updated", { date: t("date") })}</p>
      </PageHeader>
      <div className="on-light py-16 sm:py-24">
        <div className="container-page">
          <div className="max-w-[68ch] space-y-11">
            {sections.map(({ title, body, list, after }) => (
              <section key={title}>
                <h2 className="card-title text-2xl">{title}</h2>
                <div className="mt-3 space-y-4 text-muted [&_a]:font-medium [&_a]:text-violet-deep [&_a]:underline [&_a]:underline-offset-4 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
                  {body.map((paragraph) => <p key={paragraph}>{withLinks(paragraph)}</p>)}
                  {list && <ul>{list.map((item) => <li key={item}>{item}</li>)}</ul>}
                  {after?.map((paragraph) => <p key={paragraph}>{withLinks(paragraph)}</p>)}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
