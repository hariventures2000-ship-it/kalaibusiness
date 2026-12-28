import { BadgeCheck } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EnquiryHistory } from "@/components/account/EnquiryHistory";
import { PageTitle, Panel } from "@/components/account/Panel";
import "@/components/eco/eco.css";
import { BulkEnquiryForm } from "@/components/eco/Forms";
import { requireAccount } from "@/lib/auth";
import { getEnquiries } from "@/lib/customer";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("eco.account.bulk"))("title") };
}

/** Bulk orders: buyers who need large quantities ask for a price quote, and see the owner's replies here. */
export default async function EcoEnquiriesPage() {
  const { profile } = await requireAccount("/dashboard/eco-plates/enquiries");
  const [t, b, home, enquiries] = await Promise.all([
    getTranslations("eco.account.bulk"), getTranslations("eco.bulk"), getTranslations("eco.home"), getEnquiries(profile.id, "kalai-eco-plates"),
  ]);
  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      <div className="grid gap-6">
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title={t("whoTitle")}>
            <p className="mb-4 text-muted">{t("whoText")}</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {["hotels", "restaurants", "catering", "events", "retailers", "wholesale"].map((key) => (
                <li key={key} className="flex items-center gap-2.5"><BadgeCheck aria-hidden="true" className="size-5 shrink-0 text-accent" /> {home(`bulkFor.${key}`)}</li>
              ))}
            </ul>
          </Panel>
          <Panel title={t("howTitle")}>
            <ol className="grid gap-3">
              {(["one", "two", "three"] as const).map((key, index) => (
                <li key={key} className="flex gap-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent/15 text-sm font-semibold text-accent">{index + 1}</span> {b(`steps.${key}`)}
                </li>
              ))}
            </ol>
            <p className="mt-4 text-sm text-muted">{t("smallOrders")}</p>
          </Panel>
        </div>
        <section aria-labelledby="bulk-form">
          <h2 id="bulk-form" className="card-title mb-4 text-xl sm:text-2xl">{t("formTitle")}</h2>
          {/* The store's own light form, the same one buyers see on the Bulk orders page. */}
          <div className="eco !min-h-0 rounded-3xl p-2 sm:p-3">
            <BulkEnquiryForm person={{ name: profile.full_name, email: profile.email ?? "", phone: profile.phone ?? "" }} />
          </div>
        </section>
        <Panel title={t("historyTitle")}>
          <EnquiryHistory enquiries={enquiries} />
        </Panel>
      </div>
    </>
  );
}
