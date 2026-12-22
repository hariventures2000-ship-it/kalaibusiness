"use client";

import { BriefcaseBusiness, Bus, Car, Snowflake, Users, Van, Wind } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useState } from "react";
import { vehicleGroups, type Vehicle, type VehicleGroup } from "@/lib/booking";
import { buttonClass } from "../ui/Button";
import { useMoney } from "./use-money";

const groupIcons = { car: Car, tempo_traveller: Van, minivan: Van, bus: Bus };

interface VehiclePickerProps {
  vehicles: Vehicle[];
  selected: string;
  onChoose: (vehicle: Vehicle) => void;
  /** Vehicles with fewer seats than this cannot be chosen. */
  minSeats?: number;
}

export function VehiclePicker({ vehicles, selected, onChoose, minSeats = 1 }: VehiclePickerProps) {
  const t = useTranslations("booking");
  const money = useMoney();
  const [group, setGroup] = useState<VehicleGroup | "all">("all");
  const groups = vehicleGroups.filter((item) => vehicles.some((vehicle) => vehicle.group === item));
  // Vehicles that fit come first; the rest stay visible but cannot be chosen.
  const shown = vehicles
    .filter((vehicle) => group === "all" || vehicle.group === group)
    .sort((a, b) => Number(b.seats >= minSeats) - Number(a.seats >= minSeats));

  return (
    <>
      <div role="group" aria-label={t("vehicle.title")} className="mb-5 flex flex-wrap gap-2">
        {(["all", ...groups] as const).map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={item === group}
            onClick={() => setGroup(item)}
            className={`min-h-11 rounded-full border px-5 transition-colors ${
              item === group ? "border-cyan bg-cyan font-semibold text-ink" : "border-line text-muted hover:border-cyan hover:text-white"
            }`}
          >
            {t(`groups.${item}`)}
          </button>
        ))}
      </div>
      <ul className="grid gap-5 sm:grid-cols-2">
        {shown.map((vehicle) => {
          const Icon = groupIcons[vehicle.group];
          const isSelected = vehicle.id === selected;
          const fits = vehicle.seats >= minSeats;
          return (
            <li
              key={vehicle.id}
              className={`flex flex-col overflow-hidden rounded-3xl border bg-white/5 transition-colors ${isSelected ? "border-cyan" : "border-line hover:border-white/35"} ${fits ? "" : "opacity-55"}`}
            >
              <div className="relative grid aspect-[16/10] place-content-center justify-items-center bg-linear-to-br from-plum to-navy">
                {vehicle.image ? (
                  <Image src={vehicle.image} alt={vehicle.name} fill sizes="(min-width: 64rem) 28rem, (min-width: 40rem) 50vw, 100vw" className="object-cover" />
                ) : (
                  <>
                    <Icon aria-hidden="true" strokeWidth={1.1} className="size-20 text-white/55" />
                    <span className="text-sm text-muted">{t("vehicle.noPhoto")}</span>
                  </>
                )}
              </div>
              <div className="flex grow flex-col p-5">
                <p className="text-[0.95rem] text-muted">{vehicle.category}</p>
                <h3 className="card-title text-xl break-words">{vehicle.name}</h3>
                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[0.95rem]">
                  <li className="flex items-center gap-2"><Users aria-hidden="true" className="size-4 text-cyan" /> {t("vehicle.seats", { count: vehicle.seats })}</li>
                  {vehicle.bags !== null && (
                    <li className="flex items-center gap-2"><BriefcaseBusiness aria-hidden="true" className="size-4 text-cyan" /> {t("vehicle.bags", { count: vehicle.bags })}</li>
                  )}
                  <li className="flex items-center gap-2">
                    {vehicle.hasAc ? <Snowflake aria-hidden="true" className="size-4 text-cyan" /> : <Wind aria-hidden="true" className="size-4 text-cyan" />}
                    {t(vehicle.hasAc ? "vehicle.ac" : "vehicle.nonAc")}
                  </li>
                </ul>
                {vehicle.features.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {vehicle.features.map((feature) => <li key={feature} className="rounded-full bg-white/8 px-3 py-1 text-sm">{feature}</li>)}
                  </ul>
                )}
                {vehicle.description && <p className="mt-3 text-muted">{vehicle.description}</p>}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
                  <p className="font-semibold">
                    {vehicle.pricingModel && vehicle.rate !== null ? (
                      <>
                        {t("vehicle.from", { price: money(Number(vehicle.rate)) })}{" "}
                        <span className="font-normal text-muted">{t(`vehicle.units.${vehicle.pricingModel}`)}</span>
                      </>
                    ) : t("vehicle.priceOnRequest")}
                  </p>
                  {fits ? (
                    <button type="button" onClick={() => onChoose(vehicle)} className={buttonClass("primary", "!min-h-11 !px-5 !py-2")}>
                      {t("vehicle.choose")} <span className="sr-only">{vehicle.name}</span>
                    </button>
                  ) : <p className="text-sm text-muted">{t("vehicle.tooSmall", { count: minSeats })}</p>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
