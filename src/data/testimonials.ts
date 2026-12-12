import type { BusinessSlug } from "./businesses";

export interface Testimonial {
  id: string;
  customer: string;
  business: BusinessSlug;
  review: string;
  /** Whole stars from 1 to 5. */
  rating: 1 | 2 | 3 | 4 | 5;
}

/**
 * Genuine customer reviews only, published with the customer's permission.
 * As soon as one is added here, the sample cards below disappear from the site.
 *
 * Example:
 * { id: "r1", customer: "Full Name", business: "kalai-travels", review: "…", rating: 5 }
 */
export const testimonials: Testimonial[] = [];

/** Layout samples shown, clearly labelled, until real reviews exist. They carry no rating. */
export const sampleTestimonials: { id: string; business: BusinessSlug; review: string }[] = [
  { id: "s1", business: "kalai-travels", review: "This space is reserved for a real Kalai Travels customer, in their own words, about their journey." },
  { id: "s2", business: "kalai-eco-plates", review: "This space is reserved for a real Kalai Eco Plates customer, in their own words, about the products they ordered." },
  { id: "s3", business: "kalai-construction", review: "This space is reserved for a real Kalai Construction client, in their own words, about their finished project." },
];
