import { Reveal } from "./Reveal";
import { SplitText } from "./SplitText";

interface SectionHeadingProps {
  title: string;
  text?: string;
  id?: string;
  className?: string;
}

export function SectionHeading({ title, text, id, className = "" }: SectionHeadingProps) {
  return (
    <div className={`max-w-3xl ${className}`}>
      <h2 id={id} className="section-title">
        <SplitText text={title} />
      </h2>
      {text && (
        <Reveal delay={0.15}>
          <p className="mt-4 max-w-[46ch] text-lg text-muted sm:text-xl">{text}</p>
        </Reveal>
      )}
    </div>
  );
}
