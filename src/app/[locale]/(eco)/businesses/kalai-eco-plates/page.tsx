import { ArrowRight, BadgeCheck, Leaf, Package, ShieldCheck, Truck, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { Fragment, type CSSProperties } from "react";
import heroPhoto from "@/assets/images/eco-plate-table.jpg";
import arecaPhoto from "@/assets/images/eco-areca-palm.jpg";
import { ProductImage, SectionTitle, Stars } from "@/components/eco/Bits";
import { BulkEnquiryForm } from "@/components/eco/Forms";
import { ProductCard } from "@/components/eco/ProductCard";
import { SiteLink } from "@/components/ui/SiteLink";
import type { Locale } from "@/i18n/routing";
import { getBanners, getCategories, getRecentReviews, getStoreSettings, searchProducts } from "@/lib/eco/catalog";
import { storePath } from "@/lib/eco/types";
import { pageMetadata } from "@/lib/seo";
import { mediaUrl } from "@/lib/supabase/config";

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "eco.meta" });
  return pageMetadata(locale, t("title"), t("description"), storePath());
}

/** Where the hero's drifting leaves sit, how big they are, and how they move. */
const leaves = [
  { top: "12%", right: "8%", size: "4.5rem", t: "15s", d: "0s", r: "-20deg" },
  { top: "34%", right: "30%", size: "2.25rem", t: "12s", d: "-4s", r: "35deg" },
  { top: "58%", right: "12%", size: "3.25rem", t: "17s", d: "-8s", r: "10deg" },
  { top: "76%", right: "38%", size: "1.75rem", t: "11s", d: "-2s", r: "-45deg" },
  { top: "20%", right: "46%", size: "1.5rem", t: "13s", d: "-6s", r: "60deg" },
];

export default async function EcoHome() {
  const [t, locale, settings, categories, banners, featured, offers, best, newest, reviews] = await Promise.all([
    getTranslations("eco.home"), getLocale(), getStoreSettings(), getCategories(), getBanners(),
    searchProducts({ featured: true, limit: 8 }), searchProducts({ onSale: true, sort: "price_asc", limit: 4 }),
    searchProducts({ sort: "best_selling", limit: 8 }), searchProducts({ sort: "newest", limit: 8 }), getRecentReviews(6),
  ]);
  const hero = banners.find((banner) => banner.placement === "hero");
  const offerBanners = banners.filter((banner) => banner.placement === "offer").slice(0, 2);
  const topCategories = categories.filter((category) => !category.parent_id);
  const featuredItems = featured.items.length ? featured.items : newest.items;
  const bestSellers = best.items.filter((item) => item.sold > 0).slice(0, 4);
  const title = hero?.title ?? settings.hero_title ?? t("heroTitle");
  const text = hero?.subtitle ?? settings.hero_text ?? t("heroText");
  const heroImage = hero?.image_path ?? settings.hero_image_path;

  return (
    <>
      {/* ---------------------------------------------------------- hero */}
      <section className="relative isolate overflow-hidden bg-[var(--eco-forest-deep)] text-white">
        <div aria-hidden="true" className="eco-kenburns absolute inset-0 -z-10">
          {heroImage
            ? <Image src={mediaUrl(heroImage)} alt="" fill priority sizes="100vw" className="object-cover opacity-55" />
            : <Image src={heroPhoto} alt="" fill priority sizes="100vw" placeholder="blur" className="object-cover opacity-55" />}
        </div>
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(100deg,rgb(20_42_29/0.92)_0%,rgb(20_42_29/0.7)_45%,rgb(20_42_29/0.15)_100%)]" />
        <div aria-hidden="true" className="eco-glow absolute -top-1/4 right-[-10%] -z-10 size-[42rem] rounded-full bg-[radial-gradient(circle,rgb(138_165_138/0.35),transparent_65%)]" />
        {/* Drifting leaves, on the photo side only so they never sit behind the text. */}
        <div aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 w-1/2 max-md:hidden">
          {leaves.map(({ top, right, size, t: duration, d, r }) => (
            <Leaf key={`${top}-${right}`} className="eco-leaf" strokeWidth={1.2}
              style={{ top, right, width: size, height: size, "--t": duration, "--d": d, "--r": r } as CSSProperties} />
          ))}
        </div>
        <div className="eco-container grid min-h-[min(80svh,46rem)] content-center py-20">
          <div className="max-w-2xl">
            <p className="eco-stagger mb-4 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-sm font-medium backdrop-blur">
              <Leaf aria-hidden="true" className="size-4" /> {t("heroEyebrow")}
            </p>
            <h1 className="eco-display text-[clamp(2.5rem,1.6rem+4vw,4.6rem)] text-[var(--eco-beige)]">
              <span className="sr-only">{title}</span>
              <span aria-hidden="true">
                {title.split(/\s+/).map((word, index) => (
                  <Fragment key={index}>{index > 0 && " "}<span className="eco-word" style={{ "--i": index } as CSSProperties}>{word}</span></Fragment>
                ))}
              </span>
            </h1>
            <p className="eco-stagger mt-5 max-w-xl text-[1.15rem] text-white/85" style={{ "--d": "0.7s" } as CSSProperties}>{text}</p>
            <div className="eco-stagger mt-8 flex flex-wrap gap-3" style={{ "--d": "0.85s" } as CSSProperties}>
              <SiteLink href={hero?.link_url ?? storePath("/shop")} className="eco-btn eco-btn-light group">
                {hero?.button_label ?? t("shopNow")} <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-1" />
              </SiteLink>
              <SiteLink href={storePath("/categories")} className="eco-btn border border-white/40 text-white hover:bg-white/10">{t("exploreCategories")}</SiteLink>
            </div>
            <ul className="mt-10 flex flex-wrap gap-2.5">
              {([["eco", Leaf], ["quality", BadgeCheck], ["delivery", Truck]] as const).map(([key, Icon], index) => (
                <li key={key} className="eco-stagger inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-[0.9rem] text-white/90 backdrop-blur"
                  style={{ "--d": `${1 + index * 0.12}s` } as CSSProperties}>
                  <Icon aria-hidden="true" className="size-4 text-[var(--eco-sage)]" /> {t(`why.${key}.title`)}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <a href="#featured" aria-label={t("scrollDown")} className="eco-scroll-cue eco-stagger absolute bottom-6 left-1/2 h-10 w-6 -translate-x-1/2 rounded-full border-2 border-white/50 max-sm:hidden"
          style={{ "--d": "1.4s" } as CSSProperties}><span /></a>
      </section>

      {/* ---------------------------------------------------------- categories */}
      {topCategories.length > 0 && (
        <section aria-labelledby="cats" className="eco-container py-16 sm:py-20">
          <SectionTitle id="cats" eyebrow={t("categoriesEyebrow")} title={t("categoriesTitle")}
            action={<SiteLink href={storePath("/categories")} className="eco-btn eco-btn-ghost">{t("viewAll")} <ArrowRight aria-hidden="true" className="size-4" /></SiteLink>} />
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
            {topCategories.slice(0, 6).map((category) => {
              const name = locale === "ta" && category.name_ta ? category.name_ta : category.name_en;
              return (
                <li key={category.id}>
                  <SiteLink href={storePath(`/category/${category.slug}`)} className="eco-product group relative block aspect-[4/5] overflow-hidden rounded-[1.25rem] bg-[var(--eco-beige)]">
                    {category.image_path
                      ? <ProductImage path={category.image_path} alt="" sizes="(min-width: 1280px) 13rem, 45vw" />
                      : category.slug === "areca-leaf-plates"
                        ? <Image src={arecaPhoto} alt="" fill sizes="(min-width: 1280px) 13rem, 45vw" className="object-cover" placeholder="blur" />
                        : <ProductImage path={null} alt="" sizes="1px" />}
                    <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[rgb(20_42_29/0.85)] via-[rgb(20_42_29/0.15)] to-transparent" />
                    <span className="absolute inset-x-0 bottom-0 p-4">
                      <span className="eco-display block text-[1.15rem] leading-tight text-white">{name}</span>
                      <span className="mt-1 inline-flex items-center gap-1 text-sm text-white/80">{t("shopCategory")} <ArrowRight aria-hidden="true" className="size-3.5 transition-transform group-hover:translate-x-0.5" /></span>
                    </span>
                  </SiteLink>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* ---------------------------------------------------------- featured */}
      <section aria-labelledby="featured" className="eco-container pb-16 sm:pb-20">
        <SectionTitle id="featured" eyebrow={t("featuredEyebrow")} title={featured.items.length ? t("featuredTitle") : t("newTitle")}
          action={featuredItems.length > 0 ? <SiteLink href={storePath("/shop")} className="eco-btn eco-btn-ghost">{t("shopAll")} <ArrowRight aria-hidden="true" className="size-4" /></SiteLink> : undefined} />
        {featuredItems.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featuredItems.map((product, index) => <li key={product.id} className="flex"><ProductCard product={product} priority={index < 4} /></li>)}
          </ul>
        ) : (
          <div className="eco-card grid justify-items-center gap-3 px-6 py-14 text-center">
            <Package aria-hidden="true" className="size-10 text-[var(--eco-sage)]" strokeWidth={1.4} />
            <p className="eco-display text-2xl text-[var(--eco-forest)]">{t("comingSoonTitle")}</p>
            <p className="max-w-md text-muted">{t("comingSoonText")}</p>
            <SiteLink href={storePath("/bulk-orders")} className="eco-btn eco-btn-primary mt-2">{t("askBulk")}</SiteLink>
          </div>
        )}
      </section>

      {/* ---------------------------------------------------------- why choose us */}
      <section aria-labelledby="why" className="bg-[var(--eco-beige)] py-16 sm:py-20">
        <div className="eco-container">
          <SectionTitle id="why" eyebrow={t("whyEyebrow")} title={t("whyTitle")} text={t("whyText")} />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {([["eco", Leaf], ["quality", BadgeCheck], ["price", Wallet], ["delivery", Truck], ["packaging", Package]] as const).map(([key, Icon]) => (
              <li key={key} className="eco-card p-5">
                <span className="grid size-11 place-items-center rounded-2xl bg-[var(--eco-sage-soft)] text-[var(--eco-forest)]"><Icon aria-hidden="true" className="size-5" /></span>
                <h3 className="mt-4 font-semibold">{t(`why.${key}.title`)}</h3>
                <p className="mt-1.5 text-[0.93rem] text-muted">{t(`why.${key}.text`)}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------------------------------------------------------- offers */}
      {(offers.items.length > 0 || offerBanners.length > 0) && (
        <section aria-labelledby="offers" className="eco-container py-16 sm:py-20">
          <SectionTitle id="offers" eyebrow={t("offersEyebrow")} title={t("offersTitle")}
            action={<SiteLink href={storePath("/offers")} className="eco-btn eco-btn-ghost">{t("allOffers")} <ArrowRight aria-hidden="true" className="size-4" /></SiteLink>} />
          {offerBanners.length > 0 && (
            <ul className="mb-6 grid gap-4 md:grid-cols-2">
              {offerBanners.map((banner) => (
                <li key={banner.id} className="relative isolate overflow-hidden rounded-[1.5rem] bg-[var(--eco-forest)] p-7 text-white sm:p-9">
                  {banner.image_path && <Image src={mediaUrl(banner.image_path)} alt="" fill sizes="(min-width: 768px) 40rem, 100vw" className="-z-10 object-cover opacity-35" />}
                  <p className="eco-display text-[1.7rem] text-[var(--eco-beige)]">{banner.title}</p>
                  {banner.subtitle && <p className="mt-2 max-w-md text-white/85">{banner.subtitle}</p>}
                  {banner.link_url && <SiteLink href={banner.link_url} className="eco-btn eco-btn-light eco-btn-sm mt-5">{banner.button_label ?? t("shopNow")}</SiteLink>}
                </li>
              ))}
            </ul>
          )}
          {offers.items.length > 0 && (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {offers.items.map((product) => <li key={product.id} className="flex"><ProductCard product={product} /></li>)}
            </ul>
          )}
        </section>
      )}

      {/* ---------------------------------------------------------- best sellers (from real orders) */}
      {bestSellers.length > 0 && (
        <section aria-labelledby="best" className="eco-container pb-16 sm:pb-20">
          <SectionTitle id="best" eyebrow={t("bestEyebrow")} title={t("bestTitle")} text={t("bestText")} />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {bestSellers.map((product) => <li key={product.id} className="flex"><ProductCard product={product} /></li>)}
          </ul>
        </section>
      )}

      {/* ---------------------------------------------------------- reviews (approved, from buyers) */}
      {reviews.length > 0 && (
        <section aria-labelledby="reviews" className="bg-[var(--eco-sage-soft)] py-16 sm:py-20">
          <div className="eco-container">
            <SectionTitle id="reviews" eyebrow={t("reviewsEyebrow")} title={t("reviewsTitle")} />
            <ul className="grid gap-4 md:grid-cols-3">
              {reviews.slice(0, 3).map((review) => (
                <li key={review.id} className="eco-card grid content-start gap-3 p-6">
                  <Stars value={review.rating} />
                  {review.title && <p className="font-semibold">{review.title}</p>}
                  <p className="text-muted">“{review.body}”</p>
                  <p className="mt-auto flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold">{review.reviewer_name}</span>
                    {review.is_verified && <span className="inline-flex items-center gap-1 text-[var(--eco-forest)]"><ShieldCheck aria-hidden="true" className="size-4" /> {t("verified")}</span>}
                  </p>
                  {review.product && <SiteLink href={storePath(`/product/${review.product.slug}`)} className="text-sm text-[var(--eco-earth)] underline underline-offset-4">{review.product.name_en}</SiteLink>}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------- bulk and wholesale */}
      <section aria-labelledby="bulk" className="eco-container grid gap-10 py-16 sm:py-20 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <p className="eco-eyebrow mb-2">{t("bulkEyebrow")}</p>
          <h2 id="bulk" className="eco-display text-[clamp(1.7rem,1.2rem+1.8vw,2.6rem)] text-[var(--eco-forest)]">{t("bulkTitle")}</h2>
          <p className="mt-4 text-[1.05rem] text-muted">{t("bulkText")}</p>
          <ul className="mt-6 grid gap-2.5">
            {["hotels", "restaurants", "catering", "events", "retailers", "wholesale"].map((key) => (
              <li key={key} className="flex items-center gap-2.5"><BadgeCheck aria-hidden="true" className="size-5 text-[var(--eco-sage)]" /> {t(`bulkFor.${key}`)}</li>
            ))}
          </ul>
        </div>
        <BulkEnquiryForm />
      </section>
    </>
  );
}
