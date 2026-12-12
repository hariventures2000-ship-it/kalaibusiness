import { Reveal } from "./Reveal";

interface SectionHeadingProps {
  title: string;
  text?: string;
  id?: string;
  className?: string;
}

export function SectionHeading({ title, text, id, className = "" }: SectionHeadingProps) {
  return (
    <Reveal className={`max-w-3xl ${className}`}>
      <h2 id={id} className="section-title">
        {title}
      </h2>
      {text && <p className="mt-4 max-w-[46ch] text-lg text-muted sm:text-xl">{text}</p>}
    </Reveal>
  );
}
