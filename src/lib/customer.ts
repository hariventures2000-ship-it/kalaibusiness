import "server-only";
import { getLocale } from "next-intl/server";
import type { BusinessSlug } from "@/data/businesses";
import { bookingGroups, type Booking, type BookingGroup, type BookingStatus, type Vehicle } from "./booking";
import { mediaUrl } from "./supabase/config";
import { createClient, createServiceClient } from "./supabase/server";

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

interface BookingFilter {
  limit?: number;
  /** One of the groups shown on the booking pages, or several statuses. */
  group?: BookingGroup | "all";
  statuses?: readonly BookingStatus[];
  /** Matches the reference or a place name. */
  search?: string;
}

export async function getBookings(customerId: string, filter: number | BookingFilter = 50): Promise<Booking[]> {
  const { limit = 50, group = "all", statuses, search } = typeof filter === "number" ? { limit: filter } : filter;
  const supabase = await createClient();
  let query = supabase.from("bookings").select("*").eq("customer_id", customerId);
  const wanted = statuses ?? (group === "all" ? null : bookingGroups[group]);
  if (wanted) query = query.in("status", wanted);
  // Letters, digits, spaces, and hyphens only, so the text cannot change the query.
  const words = search?.replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  if (words) query = query.or(`reference.ilike.%${words}%,pickup_location.ilike.%${words}%,drop_location.ilike.%${words}%`);
  const { data, error } = await query.order("starts_at", { ascending: group === "upcoming" || group === "active" }).limit(limit);
  check(error);
  return (data ?? []) as Booking[];
}

export interface BookingCounts {
  total: number;
  upcoming: number;
  active: number;
  completed: number;
  cancelled: number;
  awaitingPayment: number;
}

/** Counts by status, read from the customer's own bookings. */
export async function getBookingCounts(customerId: string): Promise<BookingCounts> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("bookings").select("status, payment_status").eq("customer_id", customerId).limit(2000);
  check(error);
  const rows = (data ?? []) as { status: BookingStatus; payment_status: string }[];
  const count = (group: BookingGroup) => rows.filter((row) => (bookingGroups[group] as readonly string[]).includes(row.status)).length;
  return {
    total: rows.length,
    upcoming: count("upcoming"),
    active: count("active"),
    completed: count("completed"),
    cancelled: count("cancelled"),
    awaitingPayment: rows.filter((row) => ["awaiting_payment", "payment_failed"].includes(row.status) || row.payment_status === "partially_paid").length,
  };
}

export interface BookingContact {
  vehicle_name: string;
  registration_number: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  category: string;
  has_ac: boolean;
  seats: number;
  /** Full addresses, ready to show. */
  vehicleImage: string | null;
  driverPhoto: string | null;
}

export interface PaymentRecord {
  id: string;
  amount: number;
  method: "cash" | "online";
  provider_reference: string | null;
  created_at: string;
}

export interface RefundRecord {
  id: string;
  payment_id: string;
  amount: number;
  status: "requested" | "processing" | "processed" | "failed";
  created_at: string;
}

export interface BookingDetail {
  booking: Booking;
  history: { id: number; status: Booking["status"]; created_at: string; note: string | null }[];
  contact: BookingContact | null;
  payments: PaymentRecord[];
  refunds: RefundRecord[];
  summary: { price: number | null; paid: number; refunded: number; due_online: number | null };
  cancellation: { action: "cancel" | "request" | "none"; fee: number | null };
}

export async function getBooking(customerId: string, reference: string): Promise<BookingDetail | null> {
  const supabase = await createClient();
  const { data: booking, error } = await supabase
    .from("bookings").select("*").eq("customer_id", customerId).eq("reference", reference).maybeSingle();
  check(error);
  if (!booking) return null;
  const [history, contact, payments, refunds, summary, cancellation] = await Promise.all([
    supabase.from("booking_status_history").select("id, status, created_at, note").eq("booking_id", booking.id).order("created_at").order("id"),
    supabase.rpc("booking_contact", { p_booking: booking.id }).maybeSingle(),
    supabase.from("payments").select("id, amount, method, provider_reference, created_at").eq("booking_id", booking.id).order("created_at"),
    supabase.from("refunds").select("id, payment_id, amount, status, created_at").eq("booking_id", booking.id).order("created_at"),
    supabase.rpc("payment_summary", { p_booking: booking.id }),
    supabase.rpc("cancellation_quote", { p_booking: booking.id }),
  ]);
  check(history.error ?? contact.error ?? payments.error ?? refunds.error ?? summary.error ?? cancellation.error);

  let details: BookingContact | null = null;
  const raw = contact.data as (Omit<BookingContact, "vehicleImage" | "driverPhoto"> & { vehicle_image: string | null; driver_photo_path: string | null }) | null;
  if (raw) {
    let driverPhoto: string | null = null;
    // The database only returns the path to the customer of this booking, so signing it is safe.
    if (raw.driver_photo_path) {
      const { data } = (await createServiceClient()?.storage.from("driver-documents").createSignedUrl(raw.driver_photo_path, 3600)) ?? {};
      driverPhoto = data?.signedUrl ?? null;
    }
    details = { ...raw, vehicleImage: raw.vehicle_image ? mediaUrl(raw.vehicle_image) : null, driverPhoto };
  }
  return {
    booking: booking as Booking,
    history: (history.data ?? []) as BookingDetail["history"],
    contact: details,
    payments: (payments.data ?? []) as PaymentRecord[],
    refunds: (refunds.data ?? []) as RefundRecord[],
    summary: summary.data as BookingDetail["summary"],
    cancellation: cancellation.data as BookingDetail["cancellation"],
  };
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
  /** The price offered for this enquiry, when there is one. */
  quote_amount?: number | null;
  quote_details?: string | null;
  quote_valid_until?: string | null;
  quote_status?: "sent" | "accepted" | "declined" | null;
}

/** Leave the business out for every enquiry this person has sent. */
export async function getEnquiries(customerId: string, business?: BusinessSlug, limit = 50): Promise<CustomerEnquiry[]> {
  const supabase = await createClient();
  let query = supabase
    .from("customer_enquiries").select("*")
    .eq("customer_id", customerId).order("created_at", { ascending: false }).limit(limit);
  if (business) query = query.eq("business_slug", business);
  const { data, error } = await query;
  check(error);
  return (data ?? []) as CustomerEnquiry[];
}

export interface Notification {
  id: string;
  type: string;
  data: { reference?: string; subject?: string; number?: string };
  read_at: string | null;
  created_at: string;
}

/** "travel" keeps booking, payment, refund, and trip updates only. */
export async function getNotifications(userId: string, options: { kind?: "travel"; unreadOnly?: boolean; limit?: number } = {}): Promise<Notification[]> {
  const supabase = await createClient();
  let query = supabase.from("notifications").select("id, type, data, read_at, created_at").eq("user_id", userId);
  if (options.kind === "travel") query = query.or("type.like.booking%,type.like.payment%,type.like.refund%,type.like.trip%");
  if (options.unreadOnly) query = query.is("read_at", null);
  const { data, error } = await query.order("created_at", { ascending: false }).limit(options.limit ?? 50);
  check(error);
  return (data ?? []) as Notification[];
}

export interface NotificationPreferences {
  booking: boolean;
  payment: boolean;
  trip: boolean;
  general: boolean;
}

export async function getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
  const supabase = await createClient();
  const { data } = await supabase.from("notification_preferences").select("booking, payment, trip, general").eq("user_id", userId).maybeSingle();
  return (data as NotificationPreferences | null) ?? { booking: true, payment: true, trip: true, general: true };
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
