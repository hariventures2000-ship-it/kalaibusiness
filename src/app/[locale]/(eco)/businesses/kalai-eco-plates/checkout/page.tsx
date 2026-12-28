import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { Checkout } from "@/components/eco/Checkout";
import { requireAccount } from "@/lib/auth";
import { getAddresses } from "@/lib/eco/catalog";
import { storePath } from "@/lib/eco/types";
import { isRazorpayConfigured } from "@/lib/razorpay";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("eco.checkout"))("title"), robots: { index: false } };
}

/** Signed-in only: an order belongs to an account, so it can be tracked and invoiced. */
export default async function CheckoutPage() {
  await requireAccount(storePath("/checkout"));
  const [t, addresses, nonce] = await Promise.all([getTranslations("eco.checkout"), getAddresses(), headers().then((h) => h.get("x-nonce") ?? undefined)]);
  return (
    <div className="eco-container py-10 sm:py-14">
      <h1 className="eco-display mb-7 text-[clamp(2rem,1.5rem+2vw,3rem)] text-[var(--eco-forest)]">{t("title")}</h1>
      <Checkout addresses={addresses} onlineReady={isRazorpayConfigured} nonce={nonce} />
    </div>
  );
}
