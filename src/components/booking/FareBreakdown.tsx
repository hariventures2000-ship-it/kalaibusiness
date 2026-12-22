import { useTranslations } from "next-intl";
import { Fragment } from "react";
import type { Fare, FareLine } from "@/lib/booking";
import { useMoney } from "./use-money";

const known = ["base_fare", "per_km", "hourly", "full_day", "extra_km", "minimum_charge", "stops", "driver_allowance", "night_charge", "toll", "parking"] as const;

/** Shows the database's estimate line by line. It never calculates a price itself. */
/** distance: the trip's own distance, so a per-km line that bills more than that is labelled as the minimum. */
export function FareBreakdown({ fare, finalFare = null, distance = null }: { fare: Fare; finalFare?: number | null; distance?: number | null }) {
  const t = useTranslations("booking.fare");
  const money = useMoney();
  const label = (line: FareLine) => {
    if (line.code === "tax") return t("lines.tax", { label: line.label ?? "GST", rate: line.rate ?? 0 });
    if (line.code === "discount") return t("lines.discount", { rate: line.rate ?? 0 });
    const code = known.find((item) => item === line.code);
    if (!code) return line.label ?? line.code;
    if (code === "per_km" && distance && Number(line.quantity) > distance) {
      return t("lines.per_km_minimum", { quantity: line.quantity ?? 0, rate: line.rate == null ? "" : money(line.rate), distance });
    }
    return t(`lines.${code}`, { quantity: line.quantity ?? 0, rate: line.rate == null ? "" : money(line.rate) });
  };

  const manual = fare.status === "manual" || fare.total == null;
  return (
    <div>
      {manual ? finalFare === null && <p>{t("manual")}</p> : (
        <dl>
          {fare.lines.map((line, index) => (
            <Fragment key={index}>
              {line.code === "tax" && fare.subtotal != null && (
                <div className="mt-1 flex items-baseline justify-between gap-5 border-t border-line/60 py-1.5">
                  <dt className="text-muted">{t("subtotal")}</dt>
                  <dd className="whitespace-nowrap tabular-nums">{money(Number(fare.subtotal))}</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-5 py-1.5">
                <dt className="min-w-0 break-words text-muted">{label(line)}</dt>
                <dd className="whitespace-nowrap tabular-nums">{money(Number(line.amount))}</dd>
              </div>
            </Fragment>
          ))}
          <div className="mt-2 flex items-baseline justify-between gap-5 border-t border-line pt-3 text-lg font-semibold">
            <dt>{t("total")}</dt>
            <dd className="whitespace-nowrap tabular-nums">{money(Number(fare.total))}</dd>
          </div>
        </dl>
      )}
      {finalFare !== null && (
        <p className="mt-3 flex items-baseline justify-between gap-5 text-xl font-semibold text-cyan print:text-black">
          <span>{t("final")}</span>
          <span className="whitespace-nowrap tabular-nums">{money(Number(finalFare))}</span>
        </p>
      )}
      {!manual && finalFare === null && (
        <div className="mt-4 space-y-1 text-[0.95rem] text-muted">
          <p>{t("disclaimer")}</p>
          {fare.toll_at_actual && <p>{t("tollActual")}</p>}
          {fare.parking_at_actual && <p>{t("parkingActual")}</p>}
          {Number(fare.waiting_rate) > 0 && <p>{t("waiting", { price: money(Number(fare.waiting_rate)) })}</p>}
        </div>
      )}
    </div>
  );
}
