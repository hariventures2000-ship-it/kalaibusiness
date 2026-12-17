import "server-only";
import { getLocale } from "next-intl/server";
import { cache } from "react";
import type { BusinessSlug } from "@/data/businesses";
import { company, companyLinks, type CompanyDetails } from "@/data/company";
import type { Testimonial } from "@/data/testimonials";
import { isSupabaseConfigured } from "./supabase/config";
import { createPublicClient } from "./supabase/server";

/** Company details from the admin settings, falling back to src/data/company.ts for anything empty. */
export const getCompany = cache(async () => {
  const locale = await getLocale();
  let details: CompanyDetails = company;
  let cashEnabled = false;
  let cancellationCutoffHours = 24;
  let minimumNoticeHours = 2;

  if (isSupabaseConfigured) {
    const client = createPublicClient();
    const [settings, links] = await Promise.all([
      client.from("company_settings").select("*").maybeSingle(),
      client.from("social_links").select("platform, url"),
    ]);
    if (settings.error || links.error) console.error("[content] Settings unavailable:", (settings.error ?? links.error)?.message);
    const row = settings.data;
    if (row) {
      const local = (name: string): string | null => (locale === "ta" && row[`${name}_ta`]) || row[`${name}_en`] || null;
      details = {
        name: company.name,
        phone: row.phone || company.phone,
        whatsapp: row.whatsapp || company.whatsapp,
        email: row.email || company.email,
        address: local("address") ?? company.address,
        coordinates: row.latitude != null && row.longitude != null ? { lat: Number(row.latitude), lng: Number(row.longitude) } : company.coordinates,
        businessHours: local("business_hours") ?? company.businessHours,
        social: { ...company.social, ...Object.fromEntries((links.data ?? []).map(({ platform, url }) => [platform, url])) },
      };
      cashEnabled = row.cash_payment_enabled;
      cancellationCutoffHours = row.cancellation_cutoff_hours;
      minimumNoticeHours = row.minimum_notice_hours;
    }
  }
  return { ...details, links: companyLinks(details), cashEnabled, cancellationCutoffHours, minimumNoticeHours };
});

/** Published customer reviews, newest first. */
export const getTestimonials = cache(async (business?: BusinessSlug): Promise<Testimonial[]> => {
  if (!isSupabaseConfigured) return [];
  let query = createPublicClient()
    .from("testimonials")
    .select("id, customer_name, business_slug, review, rating")
    .order("created_at", { ascending: false })
    .limit(20);
  if (business) query = query.eq("business_slug", business);
  const { data, error } = await query;
  if (error) console.error("[content] Reviews unavailable:", error.message);
  return (data ?? []).map((row) => ({
    id: row.id, customer: row.customer_name, business: row.business_slug, review: row.review, rating: row.rating,
  }));
});

export interface Offering {
  id: string;
  name: string;
  description: string | null;
  priceNote: string | null;
  imagePath: string | null;
}

/** Products and services an administrator has published for a business. */
export async function getOfferings(business: BusinessSlug): Promise<Offering[]> {
  if (!isSupabaseConfigured) return [];
  const locale = await getLocale();
  const { data, error } = await createPublicClient()
    .from("business_services").select("*").eq("business_slug", business).order("sort_order").order("name_en");
  if (error) console.error("[content] Services unavailable:", error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    name: (locale === "ta" && row.name_ta) || row.name_en,
    description: (locale === "ta" && row.description_ta) || row.description_en,
    priceNote: row.price_note,
    imagePath: row.image_path,
  }));
}
