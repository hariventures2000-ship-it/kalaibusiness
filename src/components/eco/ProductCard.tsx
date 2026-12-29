"use client";

import { Eye, Heart, LoaderCircle, Plus, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { previewProduct } from "@/actions/eco";
import { SiteLink } from "@/components/ui/SiteLink";
import { storePath, type ProductCard as Card, type ProductDetail } from "@/lib/eco/types";
import { Price, ProductImage, Stars } from "./Bits";
import { useCart } from "./CartProvider";
import { VariantPicker } from "./VariantPicker";

export function WishlistButton({ productId, name, className = "" }: { productId: string; name: string; className?: string }) {
  const t = useTranslations("eco.wishlist");
  const cart = useCart();
  const [working, start] = useTransition();
  const saved = cart.wishlist.has(productId);
  return (
    <button
      type="button"
      onClick={() => start(() => cart.toggleWish(productId))}
      aria-pressed={saved}
      aria-label={saved ? t("removeNamed", { name }) : t("addNamed", { name })}
      disabled={working}
      className={`eco-icon-btn bg-white/90 shadow-sm backdrop-blur ${className}`}
    >
      <Heart aria-hidden="true" className={`size-[1.15rem] ${saved ? "fill-[var(--eco-red)] text-[var(--eco-red)]" : ""}`} />
    </button>
  );
}

export function ProductCard({ product, priority = false }: { product: Card; priority?: boolean }) {
  const t = useTranslations("eco.product");
  const locale = useLocale();
  const cart = useCart();
  const [working, start] = useTransition();
  const [quick, setQuick] = useState(false);
  const name = locale === "ta" && product.name_ta ? product.name_ta : product.name_en;
  const href = storePath(`/product/${product.slug}`);

  return (
    <article className="eco-product eco-card group relative flex flex-col overflow-hidden">
      <div className="relative aspect-[4/3.4] overflow-hidden bg-[var(--eco-beige)]">
        <ProductImage path={product.image_path} alt={name} sizes="(min-width: 1280px) 20rem, (min-width: 640px) 45vw, 92vw" priority={priority} />
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          {!product.in_stock && <span className="eco-badge bg-white/95 text-[var(--eco-red)]">{t("soldOut")}</span>}
          {product.is_new_arrival && <span className="eco-badge bg-white/95 text-[var(--eco-forest)]">{t("new")}</span>}
          {product.is_best_seller && <span className="eco-badge bg-[var(--eco-forest)] text-white">{t("bestSeller")}</span>}
        </div>
        <WishlistButton productId={product.id} name={name} className="absolute top-2.5 right-2.5 z-10" />
        <button
          type="button"
          onClick={() => setQuick(true)}
          className="eco-btn eco-btn-light eco-btn-sm absolute z-10 bottom-3 left-1/2 -translate-x-1/2 opacity-0 shadow-md transition-opacity group-hover:opacity-100 focus-visible:opacity-100 max-sm:hidden"
        >
          <Eye aria-hidden="true" className="size-4" /> {t("quickView")}
        </button>
      </div>
      <div className="flex grow flex-col gap-2 p-4 sm:p-5">
        <p className="text-[0.8rem] font-medium tracking-wide text-[var(--eco-earth)] uppercase">{product.category_name}</p>
        <h3 className="text-[1.05rem] leading-snug font-semibold">
          <SiteLink href={href} className="after:absolute after:inset-0 after:content-[''] focus:outline-none">{name}</SiteLink>
        </h3>
        {product.short_description && <p className="line-clamp-2 text-[0.93rem] text-muted">{product.short_description}</p>}
        {product.rating_count > 0 && <Stars value={product.rating_average} count={product.rating_count} />}
        <div className="mt-auto flex items-end justify-between gap-3 pt-2">
          <div>
            {product.variant_count > 1 && <span className="block text-xs text-muted">{t("from")}</span>}
            <Price price={product.price} compare={product.compare_at_price} />
          </div>
          {product.in_stock && (
            product.single_variant_id ? (
              <button
                type="button"
                onClick={() => start(async () => void (await cart.add(product.single_variant_id!, 1)))}
                disabled={working}
                aria-label={t("addNamed", { name })}
                className="eco-icon-btn relative z-10 bg-[var(--eco-forest)] text-white hover:!bg-[var(--eco-forest-deep)]"
              >
                {working ? <LoaderCircle aria-hidden="true" className="size-5 animate-spin" /> : <Plus aria-hidden="true" className="size-5" />}
              </button>
            ) : (
              <button type="button" onClick={() => setQuick(true)} className="eco-btn eco-btn-outline eco-btn-sm relative z-10">
                {t("chooseOptions")}
              </button>
            )
          )}
        </div>
      </div>
      {quick && <QuickView slug={product.slug} name={name} onClose={() => setQuick(false)} />}
    </article>
  );
}

function QuickView({ slug, name, onClose }: { slug: string; name: string; onClose: () => void }) {
  const t = useTranslations("eco.product");
  const ref = useRef<HTMLDialogElement>(null);
  const [product, setProduct] = useState<ProductDetail | null | undefined>(undefined);

  useEffect(() => {
    ref.current?.showModal();
    let live = true;
    previewProduct(slug).then((result) => live && setProduct(result));
    return () => {
      live = false;
    };
  }, [slug]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && ref.current?.close()}
      aria-label={name}
      className="m-auto w-[min(100%-1.5rem,58rem)] rounded-[1.5rem] border-0 bg-[var(--eco-paper)] p-0 text-[var(--fg)] shadow-2xl backdrop:bg-[rgb(20_42_29/0.55)] backdrop:backdrop-blur-sm"
    >
      <div className="relative grid max-h-[88svh] overflow-y-auto md:grid-cols-2">
        <button type="button" onClick={() => ref.current?.close()} aria-label={t("close")} className="eco-icon-btn absolute top-3 right-3 z-10 bg-white/90">
          <X aria-hidden="true" className="size-5" />
        </button>
        <div className="relative aspect-square bg-[var(--eco-beige)] md:aspect-auto md:min-h-[26rem]">
          <ProductImage path={product?.images[0]?.path ?? null} alt={product?.images[0]?.alt ?? name} sizes="(min-width: 768px) 29rem, 100vw" />
        </div>
        <div className="grid content-start gap-4 p-6 sm:p-8">
          {product === undefined ? (
            <p className="flex items-center gap-2 text-muted"><LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> {t("loading")}</p>
          ) : product === null ? (
            <p className="text-muted">{t("unavailable")}</p>
          ) : (
            <>
              <p className="eco-eyebrow">{product.category?.name_en}</p>
              <h2 className="eco-display text-[1.9rem] text-[var(--eco-forest)]">{name}</h2>
              {product.rating_count > 0 && <Stars value={product.rating_average} count={product.rating_count} />}
              {product.short_description && <p className="text-muted">{product.short_description}</p>}
              <VariantPicker variants={product.variants} compact />
              <SiteLink href={storePath(`/product/${product.slug}`)} className="font-semibold text-[var(--eco-forest)] underline underline-offset-4">
                {t("fullDetails")}
              </SiteLink>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
