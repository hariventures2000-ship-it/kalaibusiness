import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { Fraunces } from "next/font/google";
import type { ReactNode } from "react";
import { CartProvider } from "@/components/eco/CartProvider";
import { StoreFooter } from "@/components/eco/StoreFooter";
import { StoreHeader } from "@/components/eco/StoreHeader";
import "@/components/eco/eco.css";
import { clientMessages } from "@/i18n/client-messages";
import { getAccount } from "@/lib/auth";
import { getStoreSettings, getWishlistIds } from "@/lib/eco/catalog";

const display = Fraunces({ subsets: ["latin"], variable: "--font-eco-display", display: "swap", axes: ["opsz"] });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("eco.meta");
  return { title: { default: t("title"), template: `%s | Kalai Eco Plates` }, description: t("description") };
}

/** The Kalai Eco Plates store: its own header, footer, cart and look, inside the Kalai Agency site. */
export default async function EcoLayout({ children }: { children: ReactNode }) {
  const [account, settings, messages, t] = await Promise.all([getAccount(), getStoreSettings(), getMessages(), getTranslations("eco")]);
  const signedIn = account?.profile.status === "active";
  const wishlist = signedIn ? await getWishlistIds() : [];
  return (
    <NextIntlClientProvider messages={clientMessages(messages, ["eco", "auth"])}>
      <div className={`eco eco-store ${display.variable}`}>
        <CartProvider signedIn={signedIn} wishlist={wishlist}>
          <a href="#store" className="fixed top-2 left-2 z-[90] -translate-y-24 rounded-full bg-white px-4 py-2 font-semibold text-[var(--eco-forest)] focus:translate-y-0">
            {t("skip")}
          </a>
          <StoreHeader announcement={settings.announcement} signedIn={signedIn} />
          <div id="store" tabIndex={-1} className="outline-none">
            {settings.store_enabled ? children : (
              <section className="eco-container grid min-h-[50svh] content-center justify-items-center py-20 text-center">
                <h1 className="eco-display text-4xl text-[var(--eco-forest)]">{t("closedTitle")}</h1>
                <p className="mt-3 max-w-lg text-muted">{t("closedText")}</p>
              </section>
            )}
          </div>
          <StoreFooter />
        </CartProvider>
      </div>
    </NextIntlClientProvider>
  );
}
