import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";
import { EcoTabs } from "@/components/EcoTabs";

/** Kalai Eco Plates' online store: every section shares its menu. */
export default async function EcoLayout({ children }: { children: ReactNode }) {
  const { eco } = await getMessages();
  return (
    <>
      {/* The menu runs in the browser, so it gets its own words. */}
      <NextIntlClientProvider messages={{ eco: { tabs: eco.tabs } }}>
        <EcoTabs />
      </NextIntlClientProvider>
      {children}
    </>
  );
}
