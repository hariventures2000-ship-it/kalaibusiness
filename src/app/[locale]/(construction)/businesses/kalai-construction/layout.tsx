import type { ReactNode } from "react";
import { MotionRoot } from "@/components/mnm/MotionRoot";
import { SiteFooter } from "@/components/mnm/SiteFooter";
import { SiteHeader } from "@/components/mnm/SiteHeader";
import "@/components/mnm/mnm.css";
import { getConstructionPerson } from "@/lib/mnm/person";

export default async function ConstructionLayout({ children }: { children: ReactNode }) {
  const person = await getConstructionPerson();
  return (
    <div className="mnm">
      <a className="mnm-skip" href="#content">
        Skip to content
      </a>
      <SiteHeader person={person} />
      <main id="content">{children}</main>
      <SiteFooter signedIn={Boolean(person)} />
      <MotionRoot />
    </div>
  );
}
