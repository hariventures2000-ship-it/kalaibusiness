import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CartView } from "@/components/eco/CartView";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("eco.cart"))("title"), robots: { index: false } };
}

export default async function CartPage() {
  const t = await getTranslations("eco.cart");
  return (
    <div className="eco-container py-10 sm:py-14">
      <h1 className="eco-display mb-7 text-[clamp(2rem,1.5rem+2vw,3rem)] text-[var(--eco-forest)]">{t("title")}</h1>
      <CartView />
    </div>
  );
}
