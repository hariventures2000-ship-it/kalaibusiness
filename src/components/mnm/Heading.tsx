type Props = { lines: readonly string[]; as?: "h1" | "h2"; ghost?: string; fade?: boolean; now?: boolean };

/** Big heading. Each line slides up from behind an edge; `ghost` is the outlined word drifting behind it. */
export function Heading({ lines, as: Tag = "h2", ghost, fade, now }: Props) {
  return (
    <div className="mnm-heading" data-reveal={now ? undefined : ""} data-now={now ? "" : undefined}>
      {ghost && <span className="mnm-ghost" data-text={ghost} aria-hidden="true" />}
      <Tag>
        {lines.map((line, index) => (
          <span key={line} className="mnm-line" style={{ "--i": index } as React.CSSProperties}>
            <span className={fade && index === lines.length - 1 ? "mnm-soft" : undefined}>{line} </span>
          </span>
        ))}
      </Tag>
    </div>
  );
}
