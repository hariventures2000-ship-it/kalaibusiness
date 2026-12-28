import { Heart } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProductCard } from "@/components/eco/ProductCard";
import { SiteLink } from "@/components/ui/SiteLink";
import { getAccount } from "@/lib/auth";
import { getWishlistIds, searchProducts } from "@/lib/eco/catalog";
import { storePath } from "@/lib/eco/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("eco.wishlist"))("title"), robots: { index: false } };
}

export default async function WishlistPage() {
  const t = await getTranslations("eco.wishlist");
  const account = await getAccount();
  const ids = account ? await getWishlistIds() : [];
  // Saved products that are still on sale; a product taken off sale drops out of the list.
  const items = ids.length ? (await searchProducts({ limit: 60, sort: "newest" })).items.filter((item) => ids.includes(item.id)) : [];
  return (
    <div className="eco-container py-10 sm:py-14">
      <h1 className="eco-display mb-7 text-[clamp(2rem,1.5rem+2vw,3rem)] text-[var(--eco-forest)]">{t("title")}</h1>
      {!account ? (
        <div className="eco-card grid justify-items-center gap-3 px-6 py-16 text-center">
          <Heart aria-hidden="true" className="size-12 text-[var(--eco-sage)]" strokeWidth={1.3} />
          <p className="max-w-md text-muted">{t("signInText")}</p>
          <SiteLink href={`/login?next=${encodeURIComponent(storePath("/wishlist"))}`} className="eco-btn eco-btn-primary mt-2">{t("signInButton")}</SiteLink>
        </div>
      ) : items.length === 0 ? (
        <div className="eco-card grid justify-items-center gap-3 px-6 py-16 text-center">
          <Heart aria-hidden="true" className="size-12 text-[var(--eco-sage)]" strokeWidth={1.3} />
          <p className="eco-display text-2xl text-[var(--eco-forest)]">{t("emptyTitle")}</p>
          <p className="max-w-md text-muted">{t("emptyText")}</p>
          <SiteLink href={storePath("/shop")} className="eco-btn eco-btn-primary mt-2">{t("browse")}</SiteLink>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{items.map((item) => <li key={item.id} className="flex"><ProductCard product={item} /></li>)}</ul>
      )}
    </div>
  );
}
