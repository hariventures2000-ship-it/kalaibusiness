import type { ReactNode } from "react";
import { PageHeader } from "./PageHeader";

export interface LegalSection {
  title: string;
  body: ReactNode;
}

export function LegalPage({ title, updated, sections }: { title: string; updated: string; sections: LegalSection[] }) {
  return (
    <>
      <PageHeader title={title}>
        <p>Last updated {updated}</p>
      </PageHeader>
      <div className="on-light py-16 sm:py-24">
        <div className="container-page">
          <div className="max-w-[68ch] space-y-11">
            {sections.map(({ title: heading, body }) => (
              <section key={heading}>
                <h2 className="card-title text-2xl">{heading}</h2>
                <div className="mt-3 space-y-4 text-muted [&_a]:font-medium [&_a]:text-violet-deep [&_a]:underline [&_a]:underline-offset-4 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
                  {body}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
