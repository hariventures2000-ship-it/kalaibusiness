import { useTranslations } from "next-intl";

export interface Point { label: string; value: number; shown: string }

/** The next round number above the largest value: 1, 2, 2.5 or 5 times a power of ten. */
function roundUp(value: number, whole: boolean): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const steps = whole && power === 1 ? [1, 2, 4, 6, 8, 10] : [1, 2, 2.5, 5, 10];
  return (steps.find((step) => step * power >= value) ?? 10) * power;
}

/**
 * One measure per month, as columns or a line. Values come from the database; a month without
 * records is zero. Hovering shows the exact value and the same numbers are in the table below.
 */
export function MonthChart({ points, kind, axis, head, whole = false }: {
  points: Point[]; kind: "columns" | "line"; axis: (value: number) => string; head: [string, string]; whole?: boolean;
}) {
  const t = useTranslations("chart");
  const top = roundUp(Math.max(...points.map(({ value }) => value)), whole);
  const ticks = whole && top < 2 ? [top, 0] : [top, top / 2, 0];
  const height = (value: number) => (Math.max(0, value) / top) * 100;
  const x = (index: number) => ((index + 0.5) / points.length) * 100;
  const line = points.map(({ value }, index) => `${x(index)},${100 - height(value)}`);
  const last = points.length - 1;
  const peak = points.reduce((best, point, index) => (point.value > points[best].value ? index : best), 0);

  return (
    <div>
      <div aria-hidden="true" className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 pt-5">
        <div className="flex h-48 flex-col justify-between text-right text-xs text-muted tabular-nums">
          {ticks.map((tick) => <span key={tick} className="h-0 -translate-y-2">{axis(tick)}</span>)}
        </div>
        <div className="relative h-48">
          <div className="absolute inset-0 flex flex-col justify-between">{ticks.map((tick) => <span key={tick} className="h-px bg-white/12" />)}</div>
          {kind === "line" && (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
              <polygon points={`${x(0)},100 ${line.join(" ")} ${x(last)},100`} className="fill-violet/10" />
              <polyline points={line.join(" ")} fill="none" vectorEffect="non-scaling-stroke" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" className="stroke-violet" />
            </svg>
          )}
          <div className="absolute inset-0 flex">
            {points.map((point, index) => (
              <div key={point.label} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
                {kind === "columns"
                  ? <span className="w-[62%] max-w-6 rounded-t-[4px] bg-violet group-hover:bg-[#a78bfa]" style={{ height: `${height(point.value)}%` }} />
                  : <>
                      <span className="absolute inset-y-0 w-px bg-white/30 opacity-0 group-hover:opacity-100" />
                      <span className={`absolute size-2.5 translate-y-1/2 rounded-full bg-violet ring-2 ring-panel ${index === last ? "" : "opacity-0 group-hover:opacity-100"}`} style={{ bottom: `${height(point.value)}%` }} />
                    </>}
                {index === (kind === "line" ? last : peak) && point.value > 0 && (
                  <span className={`absolute mb-2 text-xs font-semibold whitespace-nowrap group-hover:opacity-0 ${index === last ? "right-0" : ""}`} style={{ bottom: `${height(point.value)}%` }}>{point.shown}</span>
                )}
                <span className={`pointer-events-none absolute -top-5 z-10 hidden rounded-lg border border-line bg-ink px-2.5 py-1.5 text-center text-xs whitespace-nowrap shadow-xl group-hover:block ${index < 2 ? "left-0" : index > last - 2 ? "right-0" : ""}`}>
                  <span className="block text-sm font-semibold">{point.shown}</span><span className="text-muted">{point.label}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="col-start-2 mt-2 flex text-xs text-muted">
          {points.map((point, index) => (
            <span key={point.label} className={`min-w-0 flex-1 text-center whitespace-nowrap ${(last - index) % 2 ? "max-2xl:invisible" : ""}`}>{point.label.split(" ")[0]}</span>
          ))}
        </div>
      </div>
      <details className="mt-4 text-sm">
        <summary className="link">{t("asTable")}</summary>
        <table className="mt-2 w-full max-w-md">
          <thead className="text-left text-muted"><tr><th scope="col" className="py-1 font-medium">{head[0]}</th><th scope="col" className="py-1 text-right font-medium">{head[1]}</th></tr></thead>
          <tbody className="divide-y divide-line">{points.map((point) => <tr key={point.label}><td className="py-1">{point.label}</td><td className="py-1 text-right tabular-nums">{point.shown}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}

/** Labelled bars, each with its number, so nothing depends on reading the length alone. */
export function Bars({ rows, format }: { rows: { label: string; value: number }[]; format: (value: number) => string }) {
  const most = Math.max(1, ...rows.map(({ value }) => value));
  return (
    <ul className="grid gap-3">
      {rows.map(({ label, value }) => (
        <li key={label}>
          <div className="flex justify-between gap-4"><span>{label}</span><span className="font-semibold tabular-nums">{format(value)}</span></div>
          <div aria-hidden="true" className="mt-1 h-2 rounded-full bg-white/8"><div className="h-full rounded-full bg-violet" style={{ width: `${(value / most) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
