import type { BusinessSlug } from "./businesses";

/** A genuine customer review. Add reviews in the admin site under Reviews. */
export interface Testimonial {
  id: string;
  customer: string;
  business: BusinessSlug;
  review: string;
  rating: number;
}
