import type { ReactNode } from "react";
import { MotionRoot } from "@/components/mnm/MotionRoot";
import { SiteFooter } from "@/components/mnm/SiteFooter";
import { SiteHeader } from "@/components/mnm/SiteHeader";
import "@/components/mnm/mnm.css";

export default function ConstructionLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mnm">
      <a className="mnm-skip" href="#content">
        Skip to content
      </a>
      <SiteHeader />
      <main id="content">{children}</main>
      <SiteFooter />
      <MotionRoot />
    </div>
  );
}
