import { Star } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";
import { businesses, getBusiness, type BusinessSlug } from "@/data/businesses";
import { getTestimonials } from "@/lib/content";
import { Scene } from "./home/Scene";
import { ReviewCarousel } from "./ReviewCarousel";
import { Reveal } from "./ui/Reveal";
import { SectionHeading } from "./ui/SectionHeading";

interface ReviewCardProps {
  business: BusinessSlug;
  review?: string;
  customer?: string;
  rating?: number;
}

const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

/** A card without a customer is a layout sample and says so. */
async function ReviewCard({ business, review, customer, rating }: ReviewCardProps) {
  const t = await getTranslations("reviews");
  const { name, accent } = getBusiness(business);
  return (
    <article style={{ "--accent": accent } as CSSProperties} className="glass glass-glow flex h-full flex-col rounded-3xl p-7">
      <div className="flex items-center justify-between gap-4">
        <span className="flex gap-1 text-accent" role="img" aria-label={rating ? t("stars", { rating }) : t("noRating")}>
          {[1, 2, 3, 4, 5].map((star) => (
            <Star key={star} aria-hidden="true" className={`size-5 ${rating && star <= rating ? "fill-current" : "opacity-45"}`} />
          ))}
        </span>
        {!customer && (
          <span className="rounded-full border border-dashed border-accent px-3 py-1 text-sm font-medium text-accent">{t("sample")}</span>
        )}
      </div>
      <p className="mt-6 grow text-lg leading-relaxed">{review ?? t("sampleText", { name })}</p>
      <div className="mt-7 flex items-center gap-4">
        <span
          aria-hidden="true"
          className="card-title grid size-12 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--accent)_22%,transparent)] text-accent"
        >
          {customer ? initials(customer) : "–"}
        </span>
        <div>
          <p className="font-semibold">{customer ?? t("sampleName")}</p>
          <p className="text-base text-muted">{name}</p>
        </div>
      </div>
    </article>
  );
}

export async function Testimonials() {
  const t = await getTranslations("reviews");
  const reviews = await getTestimonials();
  return (
    <section id="reviews" data-scene="" tabIndex={-1} aria-labelledby="reviews-title" className="scene relative overflow-hidden bg-navy py-20 sm:py-28">
      <div aria-hidden="true" className="orb top-0 right-[-14%] size-[46rem] opacity-30" />
      <Scene>
        <div className="container-page relative">
          <SectionHeading id="reviews-title" title={t("title")} text={t("text")} />
          <Reveal from="right" className="mt-10">
            <ReviewCarousel label={t("label")}>
              {reviews.length > 0
                ? reviews.map(({ id, ...review }) => <ReviewCard key={id} {...review} />)
                : businesses.map(({ slug }) => <ReviewCard key={slug} business={slug} />)}
            </ReviewCarousel>
          </Reveal>
        </div>
      </Scene>
    </section>
  );
}

/** Genuine reviews for one business. Shows nothing until there are some. */
export async function BusinessReviews({ slug }: { slug: BusinessSlug }) {
  const t = await getTranslations("reviews");
  const reviews = await getTestimonials(slug);
  if (reviews.length === 0) return null;
  return (
    <section aria-labelledby="business-reviews-title" className="bg-navy py-20 sm:py-28">
      <div className="container-page">
        <SectionHeading id="business-reviews-title" title={t("label")} />
        <div className="mt-10">
          <ReviewCarousel label={t("label")}>
            {reviews.map(({ id, ...review }) => <ReviewCard key={id} {...review} />)}
          </ReviewCarousel>
        </div>
      </div>
    </section>
  );
}
