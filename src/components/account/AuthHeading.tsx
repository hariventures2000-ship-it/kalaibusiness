export function AuthHeading({ title, text }: { title: string; text: string }) {
  return (
    <>
      <h1 className="section-title !text-[clamp(1.5rem,5vw,2.2rem)] lang-ta:!text-[clamp(1.35rem,4.5vw,1.9rem)]">{title}</h1>
      <p className="mt-2 mb-7 text-muted">{text}</p>
    </>
  );
}
