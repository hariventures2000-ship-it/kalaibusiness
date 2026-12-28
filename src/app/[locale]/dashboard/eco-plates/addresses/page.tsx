import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AddressBook } from "@/components/account/AddressBook";
import { PageTitle } from "@/components/account/Panel";
import "@/components/eco/eco.css";
import { requireAccount } from "@/lib/auth";
import { getAddresses } from "@/lib/eco/catalog";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("eco.address"))("title") };
}

export default async function AddressesPage() {
  await requireAccount("/dashboard/eco-plates/addresses");
  const [t, addresses] = await Promise.all([getTranslations("eco.address"), getAddresses()]);
  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      {/* The store's own light style, so the form looks the same here and at checkout. */}
      <div className="eco !min-h-0 rounded-3xl p-4 sm:p-6"><AddressBook addresses={addresses} /></div>
    </>
  );
}
