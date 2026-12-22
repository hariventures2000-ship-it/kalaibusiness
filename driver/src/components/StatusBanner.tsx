import { ShieldAlert, ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { DriverSelf } from "@/lib/access";

/** Tells a driver who is not active why, and what happens next. Active drivers see nothing. */
export async function StatusBanner({ driver }: { driver: DriverSelf }) {
  if (driver.status === "active") return null;
  const t = await getTranslations("account");
  const pending = driver.status === "pending_verification";
  const Icon = pending ? ShieldCheck : ShieldAlert;
  return (
    <div role="status" className={`mb-6 flex gap-3 rounded-2xl border p-4 ${pending ? "border-[#ffb86b]/45 bg-[#ffb86b]/10" : "border-danger/50 bg-danger/10"}`}>
      <Icon aria-hidden="true" className={`mt-0.5 size-6 shrink-0 ${pending ? "text-[#ffcf99]" : "text-danger"}`} />
      <div>
        <p className="font-semibold">{t(`banner.${driver.status}.title`)}</p>
        <p className="text-muted">{t(`banner.${driver.status}.text`)}</p>
        {driver.status_reason && !pending && <p className="mt-1"><span className="text-muted">{t("reason")}:</span> {driver.status_reason}</p>}
      </div>
    </div>
  );
}
