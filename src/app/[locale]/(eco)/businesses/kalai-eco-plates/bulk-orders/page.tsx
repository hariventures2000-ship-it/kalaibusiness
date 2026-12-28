import { BadgeCheck } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BulkEnquiryForm } from "@/components/eco/Forms";
import type { Locale } from "@/i18n/routing";
import { storePath } from "@/lib/eco/types";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates/bulk-orders">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "eco.home" });
  return pageMetadata(locale, t("bulkTitle"), t("bulkText"), storePath("/bulk-orders"));
}

export default async function BulkOrdersPage() {
  const t = await getTranslations("eco.home");
  const b = await getTranslations("eco.bulk");
  return (
    <div className="eco-container grid gap-10 py-10 sm:py-14 lg:grid-cols-[0.85fr_1.15fr]">
      <div>
        <p className="eco-eyebrow mb-2">{t("bulkEyebrow")}</p>
        <h1 className="eco-display text-[clamp(2rem,1.5rem+2vw,3rem)] text-[var(--eco-forest)]">{t("bulkTitle")}</h1>
        <p className="mt-4 text-[1.05rem] text-muted">{t("bulkText")}</p>
        <ul className="mt-6 grid gap-2.5">
          {["hotels", "restaurants", "catering", "events", "retailers", "wholesale"].map((key) => (
            <li key={key} className="flex items-center gap-2.5"><BadgeCheck aria-hidden="true" className="size-5 text-[var(--eco-sage)]" /> {t(`bulkFor.${key}`)}</li>
          ))}
        </ul>
        <ol className="eco-card mt-8 grid gap-3 p-5">
          {(["one", "two", "three"] as const).map((key, index) => (
            <li key={key} className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--eco-sage-soft)] text-sm font-semibold text-[var(--eco-forest)]">{index + 1}</span> {b(`steps.${key}`)}</li>
          ))}
        </ol>
      </div>
      <BulkEnquiryForm />
    </div>
  );
}
