import { Compass } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { TravelNav } from "@/components/account/TravelNav";

/** Kalai Travels' own workspace inside the account, with its section menu. */
export default async function TravelsLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("travel");
  return (
    <div style={{ "--accent": "#38d9f8" } as React.CSSProperties}>
      <div className="mb-6 print:hidden">
        <div className="mb-4 flex items-center gap-3">
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-linear-to-br from-cyan/25 to-violet/20 text-cyan">
            <Compass className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm text-muted">{t("workspace")}</p>
            <p className="card-title text-lg leading-tight">Kalai Travels</p>
          </div>
        </div>
        <TravelNav />
      </div>
      {children}
    </div>
  );
}
