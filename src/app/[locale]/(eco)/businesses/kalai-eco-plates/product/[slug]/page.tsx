import { ChevronRight, Leaf, ShieldCheck, Truck } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Stars } from "@/components/eco/Bits";
import { ProductCard, WishlistButton } from "@/components/eco/ProductCard";
import { Gallery, ReportButton, ReviewForm } from "@/components/eco/ProductPage";
import { VariantPicker } from "@/components/eco/VariantPicker";
import { SiteLink } from "@/components/ui/SiteLink";
import type { Locale } from "@/i18n/routing";
import { getProduct, getReviews, getStoreSettings, searchProducts } from "@/lib/eco/catalog";
import { storePath } from "@/lib/eco/types";
import { pageMetadata, siteUrl } from "@/lib/seo";
import { mediaUrl } from "@/lib/supabase/config";

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates/product/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const product = await getProduct(slug);
  if (!product) return {};
  const name = locale === "ta" && product.name_ta ? product.name_ta : product.name_en;
  const meta = pageMetadata(locale as Locale, name, product.short_description ?? product.description?.slice(0, 160) ?? name, storePath(`/product/${slug}`));
  const image = product.images[0];
  return image ? { ...meta, openGraph: { ...meta.openGraph, images: [{ url: mediaUrl(image.path), alt: image.alt ?? name }] } } : meta;
}

/** "Name: value" lines, as the owner types them. */
const specRows = (text: string | null) =>
  (text ?? "").split("\n").map((line) => line.split(/:([\s\S]*)/)).filter(([key, value]) => key?.trim() && value?.trim()).map(([key, value]) => [key.trim(), value.trim()]);

export default async function ProductPage({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates/product/[slug]">) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();
  const [t, locale, format, reviews, related, settings, nonce] = await Promise.all([
    getTranslations("eco.product"), getLocale(), getFormatter(), getReviews(product.id),
    searchProducts({ category: product.category?.slug, limit: 5 }), getStoreSettings(), headers().then((h) => h.get("x-nonce") ?? undefined),
  ]);
  const name = locale === "ta" && product.name_ta ? product.name_ta : product.name_en;
  const specs = [
    ...(product.material ? [[t("material"), product.material]] : []),
    ...(product.product_type ? [[t("type"), product.product_type]] : []),
    ...(product.brand ? [[t("brand"), product.brand]] : []),
    ...specRows(product.specifications),
    [t("origin"), product.origin_country],
    ...(product.hsn_code ? [[t("hsn"), product.hsn_code]] : []),
    [t("gst"), `${product.gst_rate}%`],
  ];
  const packs = product.variants.filter((variant) => variant.dimensions || variant.weight_grams || variant.color || variant.pack_size);
  const others = related.items.filter((item) => item.id !== product.id).slice(0, 4);
  const lowest = product.variants.reduce<number | null>((low, v) => (low === null || v.price < low ? v.price : low), null);

  // Facts a search engine can show. Only what the page itself says.
  const structured = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description: product.short_description ?? product.description ?? undefined,
    sku: product.variants[0]?.sku,
    brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
    image: product.images.map((image) => mediaUrl(image.path)),
    category: product.category?.name_en,
    ...(product.rating_count > 0 && { aggregateRating: { "@type": "AggregateRating", ratingValue: product.rating_average, reviewCount: product.rating_count } }),
    offers: product.variants.map((variant) => ({
      "@type": "Offer", sku: variant.sku, name: variant.name, price: variant.price.toFixed(2), priceCurrency: "INR",
      availability: variant.stock >= variant.min_quantity ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${siteUrl}/${locale}${storePath(`/product/${product.slug}`)}`,
    })),
  };

  return (
    <div className="eco-container py-8 sm:py-12">
      <script type="application/ld+json" nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }} />
      <nav aria-label={t("breadcrumb")} className="mb-6 text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><SiteLink href={storePath()} className="hover:text-[var(--eco-forest)]">{t("home")}</SiteLink></li>
          <ChevronRight aria-hidden="true" className="size-3.5" />
          <li><SiteLink href={storePath("/shop")} className="hover:text-[var(--eco-forest)]">{t("shop")}</SiteLink></li>
          {product.category && (<><ChevronRight aria-hidden="true" className="size-3.5" /><li><SiteLink href={storePath(`/category/${product.category.slug}`)} className="hover:text-[var(--eco-forest)]">{product.category.name_en}</SiteLink></li></>)}
          <ChevronRight aria-hidden="true" className="size-3.5" />
          <li aria-current="page" className="text-[var(--fg)]">{name}</li>
        </ol>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-14">
        <Gallery images={product.images} name={name} />
        <div className="grid content-start gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {product.is_new_arrival && <span className="eco-badge bg-[var(--eco-sage-soft)] text-[var(--eco-forest)]">{t("new")}</span>}
                {product.is_best_seller && <span className="eco-badge bg-[var(--eco-forest)] text-white">{t("bestSeller")}</span>}
              </div>
              <h1 className="eco-display text-[clamp(1.9rem,1.4rem+2vw,2.8rem)] text-[var(--eco-forest)]">{name}</h1>
              {product.rating_count > 0 && <a href="#reviews" className="mt-2 inline-block"><Stars value={product.rating_average} count={product.rating_count} size="md" /></a>}
            </div>
            <WishlistButton productId={product.id} name={name} className="shrink-0 border border-[var(--line)]" />
          </div>
          {product.short_description && <p className="text-[1.08rem] text-muted">{product.short_description}</p>}
          <div className="eco-card p-5 sm:p-6"><VariantPicker variants={product.variants} /></div>
          <ul className="grid gap-2.5 text-[0.95rem]">
            <li className="flex items-start gap-2.5"><Truck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[var(--eco-sage)]" />
              {settings.free_shipping_threshold !== null ? t("freeShipping", { amount: format.number(settings.free_shipping_threshold, { style: "currency", currency: "INR", maximumFractionDigits: 0 }) }) : t("shippingAtCheckout")}
            </li>
            <li className="flex items-start gap-2.5"><ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[var(--eco-sage)]" /> {t("securePayment")}</li>
            {settings.return_window_days > 0 && <li className="flex items-start gap-2.5"><Leaf aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[var(--eco-sage)]" /> {t("returns", { days: settings.return_window_days })}</li>}
          </ul>
          {lowest !== null && <p className="sr-only">{t("fromPriceSr", { price: lowest })}</p>}
        </div>
      </div>

      <div className="mt-14 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="grid content-start gap-6">
          {product.description && (
            <section className="eco-card p-6 sm:p-8">
              <h2 className="eco-display mb-3 text-2xl text-[var(--eco-forest)]">{t("description")}</h2>
              <div className="eco-prose text-[1.02rem]">{product.description.split(/\n{2,}/).map((part, i) => <p key={i} className="whitespace-pre-line">{part}</p>)}</div>
            </section>
          )}
          {(product.eco_info || product.certifications || product.manufacturing) && (
            <section className="eco-card bg-[var(--eco-sage-soft)] p-6 sm:p-8">
              <h2 className="eco-display mb-3 flex items-center gap-2 text-2xl text-[var(--eco-forest)]"><Leaf aria-hidden="true" className="size-6" /> {t("ecoTitle")}</h2>
              <dl className="grid gap-4">
                {product.eco_info && <div><dt className="font-semibold">{t("ecoInfo")}</dt><dd className="mt-1 whitespace-pre-line text-muted">{product.eco_info}</dd></div>}
                {product.certifications && <div><dt className="font-semibold">{t("certifications")}</dt><dd className="mt-1 whitespace-pre-line text-muted">{product.certifications}</dd></div>}
                {product.manufacturing && <div><dt className="font-semibold">{t("manufacturing")}</dt><dd className="mt-1 whitespace-pre-line text-muted">{product.manufacturing}</dd></div>}
              </dl>
            </section>
          )}
        </div>
        <section className="eco-card content-start p-6 sm:p-8">
          <h2 className="eco-display mb-3 text-2xl text-[var(--eco-forest)]">{t("specifications")}</h2>
          <dl className="divide-y divide-[var(--line)]">
            {specs.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[minmax(7rem,0.8fr)_1fr] gap-3 py-2.5">
                <dt className="text-muted">{label}</dt><dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
          {packs.length > 0 && (
            <>
              <h3 className="mt-6 mb-2 font-semibold">{t("packDetails")}</h3>
              <ul className="grid gap-2 text-[0.93rem]">
                {packs.map((variant) => (
                  <li key={variant.id} className="rounded-xl bg-[var(--eco-cream)] px-3 py-2">
                    <span className="font-medium">{variant.name}</span>
                    <span className="block text-muted">
                      {[variant.pack_size && t("pieces", { count: variant.pack_size }), variant.dimensions, variant.weight_grams && t("weight", { grams: variant.weight_grams }), variant.color].filter(Boolean).join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <section id="reviews" aria-labelledby="reviews-title" className="mt-14 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <h2 id="reviews-title" className="eco-display text-[1.9rem] text-[var(--eco-forest)]">{t("reviewsTitle")}</h2>
          {product.rating_count > 0 && <p className="mt-2 flex items-center gap-2"><Stars value={product.rating_average} size="md" /> <span className="text-muted">{t("ratingSummary", { value: product.rating_average.toFixed(1), count: product.rating_count })}</span></p>}
          {reviews.length === 0 ? <p className="eco-card mt-5 p-6 text-muted">{t("noReviews")}</p> : (
            <ul className="mt-5 grid gap-4">
              {reviews.map((review) => (
                <li key={review.id} className="eco-card grid gap-2 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Stars value={review.rating} />
                    <time dateTime={review.created_at} className="text-sm text-muted">{format.dateTime(new Date(review.created_at), { dateStyle: "medium" })}</time>
                  </div>
                  {review.title && <p className="font-semibold">{review.title}</p>}
                  <p className="whitespace-pre-line text-muted">{review.body}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span><span className="font-semibold">{review.reviewer_name}</span>{review.is_verified && <span className="ml-2 inline-flex items-center gap-1 text-[var(--eco-forest)]"><ShieldCheck aria-hidden="true" className="size-4" /> {t("verifiedPurchase")}</span>}</span>
                    <ReportButton reviewId={review.id} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="eco-card content-start p-6">
          <h3 className="eco-display mb-1 text-xl text-[var(--eco-forest)]">{t("writeReview")}</h3>
          <p className="mb-4 text-sm text-muted">{t("reviewRule")}</p>
          <ReviewForm productId={product.id} />
        </div>
      </section>

      {others.length > 0 && (
        <section aria-labelledby="related" className="mt-16">
          <h2 id="related" className="eco-display mb-6 text-[1.9rem] text-[var(--eco-forest)]">{t("related")}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{others.map((item) => <li key={item.id} className="flex"><ProductCard product={item} /></li>)}</ul>
        </section>
      )}
    </div>
  );
}
