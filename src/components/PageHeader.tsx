import type { ReactNode } from "react";
import { Reveal } from "./ui/Reveal";
import { SplitText } from "./ui/SplitText";

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="relative isolate overflow-hidden bg-ink pt-36 pb-16 sm:pt-48 sm:pb-24">
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <div className="orb -top-1/2 right-[-5%] size-[48rem] opacity-60 [animation:drift_16s_ease-in-out_infinite_alternate]" />
        <div className="orb -bottom-2/3 left-[-5%] size-[40rem] opacity-30 [--orb:var(--color-cyan)]" />
      </div>
      <Reveal className="container-page">
        <h1 className="display max-w-[16ch] text-[clamp(2.1rem,7.4vw,5.25rem)] uppercase lang-ta:text-[clamp(1.8rem,6vw,4.2rem)]"><SplitText text={title} /></h1>
        {children && <div className="mt-6 max-w-[52ch] text-lg text-[#d5d8ea] sm:text-xl">{children}</div>}
      </Reveal>
    </header>
  );
}
