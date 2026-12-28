import { Leaf } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { CSSProperties, ReactNode } from "react";
import { EcoNav } from "@/components/account/EcoNav";

/** Kalai Eco Plates' own workspace inside the account: orders, addresses and enquiries. */
export default async function EcoAccountLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("eco.account");
  return (
    <div style={{ "--accent": "#8fd19e" } as CSSProperties}>
      <div className="mb-6 print:hidden">
        <div className="mb-4 flex items-center gap-3">
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-[#8fd19e]/15 text-[#8fd19e]"><Leaf className="size-5" /></span>
          <div className="min-w-0">
            <p className="text-sm text-muted">{t("workspace")}</p>
            <p className="card-title text-lg leading-tight">Kalai Eco Plates</p>
          </div>
        </div>
        <EcoNav />
      </div>
      {children}
    </div>
  );
}
