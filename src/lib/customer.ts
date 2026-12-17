import "server-only";
import { getLocale } from "next-intl/server";
import type { BusinessSlug } from "@/data/businesses";
import type { Booking, Vehicle } from "./booking";
import { mediaUrl } from "./supabase/config";
import { createClient } from "./supabase/server";

/** Everything here runs as the signed-in customer, so the database only returns their own records. */

function check(error: { message: string } | null) {
  // Shown as the friendly error page rather than as an empty list that looks like lost data.
  if (error) throw new Error(`Database: ${error.message}`);
}

export async function getVehicles(): Promise<Vehicle[]> {
  const supabase = await createClient();
  const tamil = (await getLocale()) === "ta";
  const { data, error } = await supabase.rpc("vehicle_catalog");
  check(error);
  return ((data ?? []) as Record<string, never>[]).map((row) => ({
    id: row.id,
    name: row.name,
    group: row.vehicle_group,
    category: (tamil && row.category_ta) || row.category_en,
    seats: row.seats,
    bags: row.luggage_bags,
    hasAc: row.has_ac,
    features: row.features,
    description: (tamil && row.description_ta) || row.description_en,
    image: row.images?.[0] ? mediaUrl(row.images[0]) : null,
    pricingModel: row.pricing_model,
    rate: row.rate,
  }));
}

export async function getBookings(customerId: string, limit = 50): Promise<Booking[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings").select("*").eq("customer_id", customerId).order("created_at", { ascending: false }).limit(limit);
  check(error);
  return (data ?? []) as Booking[];
}

export interface BookingDetail {
  booking: Booking;
  history: { id: number; status: Booking["status"]; created_at: string }[];
  contact: { vehicle_name: string; registration_number: string | null; driver_name: string | null; driver_phone: string | null } | null;
}

export async function getBooking(customerId: string, reference: string): Promise<BookingDetail | null> {
  const supabase = await createClient();
  const { data: booking, error } = await supabase
    .from("bookings").select("*").eq("customer_id", customerId).eq("reference", reference).maybeSingle();
  check(error);
  if (!booking) return null;
  const [history, contact] = await Promise.all([
    supabase.from("booking_status_history").select("id, status, created_at").eq("booking_id", booking.id).order("created_at").order("id"),
    supabase.rpc("booking_contact", { p_booking: booking.id }).maybeSingle(),
  ]);
  check(history.error ?? contact.error);
  return { booking: booking as Booking, history: (history.data ?? []) as BookingDetail["history"], contact: contact.data as BookingDetail["contact"] };
}

export interface CustomerEnquiry {
  id: string;
  business_slug: BusinessSlug | null;
  kind: "enquiry" | "quotation";
  subject: string;
  message: string;
  status: "new" | "in_progress" | "responded" | "closed";
  response: string | null;
  created_at: string;
}

/** Leave the business out for every enquiry this person has sent. */
export async function getEnquiries(customerId: string, business?: BusinessSlug, limit = 50): Promise<CustomerEnquiry[]> {
  const supabase = await createClient();
  let query = supabase
    .from("customer_enquiries").select("id, business_slug, kind, subject, message, status, response, created_at")
    .eq("customer_id", customerId).order("created_at", { ascending: false }).limit(limit);
  if (business) query = query.eq("business_slug", business);
  const { data, error } = await query;
  check(error);
  return (data ?? []) as CustomerEnquiry[];
}

export interface Notification {
  id: string;
  type: string;
  data: { reference?: string; subject?: string };
  read_at: string | null;
  created_at: string;
}

export async function getNotifications(userId: string): Promise<Notification[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications").select("id, type, data, read_at, created_at")
    .eq("user_id", userId).order("created_at", { ascending: false }).limit(50);
  check(error);
  return (data ?? []) as Notification[];
}

export async function countUnread(userId: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null);
  return count ?? 0;
}

/** Profile photos are private, so each page gets an address that works for one hour. */
export async function getAvatarUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from("avatars").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}
