import { Star } from "lucide-react";
import type { CSSProperties } from "react";
import { getBusiness, type BusinessSlug } from "@/data/businesses";
import { sampleTestimonials, testimonials } from "@/data/testimonials";
import { ReviewCarousel } from "./ReviewCarousel";
import { Reveal } from "./ui/Reveal";
import { SectionHeading } from "./ui/SectionHeading";

interface ReviewCardProps {
  business: BusinessSlug;
  review: string;
  customer?: string;
  rating?: number;
}

const initials = (name: string) =>
  name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

/** A card without a customer is a layout sample and says so. */
function ReviewCard({ business, review, customer, rating }: ReviewCardProps) {
  const { name, accent } = getBusiness(business);
  return (
    <article style={{ "--accent": accent } as CSSProperties} className="glass glass-glow flex h-full flex-col rounded-3xl p-7">
      <div className="flex items-center justify-between gap-4">
        <span className="flex gap-1 text-accent" role="img" aria-label={rating ? `${rating} out of 5 stars` : "No rating yet"}>
          {[1, 2, 3, 4, 5].map((star) => (
            <Star key={star} aria-hidden="true" className={`size-5 ${rating && star <= rating ? "fill-current" : "opacity-45"}`} />
          ))}
        </span>
        {!customer && (
          <span className="rounded-full border border-dashed border-accent px-3 py-1 text-sm font-medium text-accent">Sample</span>
        )}
      </div>
      <p className="mt-6 grow text-lg leading-relaxed">{review}</p>
      <div className="mt-7 flex items-center gap-4">
        <span
          aria-hidden="true"
          className="card-title grid size-12 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--accent)_22%,transparent)] text-accent"
        >
          {customer ? initials(customer) : "–"}
        </span>
        <div>
          <p className="font-semibold">{customer ?? "Customer name"}</p>
          <p className="text-base text-muted">{name}</p>
        </div>
      </div>
    </article>
  );
}

export function Testimonials() {
  const hasReviews = testimonials.length > 0;
  return (
    <section id="reviews" tabIndex={-1} aria-labelledby="reviews-title" className="relative overflow-hidden bg-navy py-20 sm:py-28">
      <div aria-hidden="true" className="orb top-0 right-[-14%] size-[46rem] opacity-30" />
      <div className="container-page relative">
        <SectionHeading id="reviews-title" title="What our customers say" text="Customer experiences inspire us to do better." />
        <Reveal className="mt-10">
          <ReviewCarousel label="Customer reviews">
            {hasReviews
              ? testimonials.map(({ id, ...review }) => <ReviewCard key={id} {...review} />)
              : sampleTestimonials.map(({ id, ...sample }) => <ReviewCard key={id} {...sample} />)}
          </ReviewCarousel>
        </Reveal>
      </div>
    </section>
  );
}

/** Genuine reviews for one business. Shows nothing until there are some. */
export function BusinessReviews({ slug }: { slug: BusinessSlug }) {
  const reviews = testimonials.filter((item) => item.business === slug);
  if (reviews.length === 0) return null;
  return (
    <section aria-labelledby="business-reviews-title" className="bg-navy py-20 sm:py-28">
      <div className="container-page">
        <SectionHeading id="business-reviews-title" title="Customer reviews" />
        <div className="mt-10">
          <ReviewCarousel label="Customer reviews">
            {reviews.map(({ id, ...review }) => <ReviewCard key={id} {...review} />)}
          </ReviewCarousel>
        </div>
      </div>
    </section>
  );
}
