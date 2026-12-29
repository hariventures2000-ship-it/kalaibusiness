import "server-only";
import { getLocale } from "next-intl/server";
import type { BusinessSlug } from "./access";
import { createClient } from "./supabase/server";

type Amount = number | string;
interface Sum { count: number; amount: Amount }
export interface Dashboard {
  customers: number;
  enquiries: { total: number; new: number; open: number; quotes_waiting: number; quotes_accepted: number; accepted_value: Amount };
  /** Null when a business without trips is chosen. */
  travel: {
    drivers: number; active_drivers: number; drivers_to_verify: number; active_vehicles: number;
    bookings: Record<"total" | "pending" | "awaiting_payment" | "confirmed" | "active" | "completed" | "cancelled" | "cancellation_requested", number>;
    money: {
      booking_value: Amount; captured: Amount; captured_online: Amount; captured_cash: Amount; refunded: Amount; refunds_done: number;
      refunds_open: Sum; refunds_failed: number; failed: Sum; pending: Sum;
    };
  } | null;
  months: { month: string; captured: Amount; transactions: number; refunded: Amount; bookings: number; enquiries: number; customers: number }[];
  businesses: { slug: BusinessSlug; bookings: number; net: Amount; enquiries: number; open_enquiries: number; accepted_value: Amount; offerings: number }[];
}

/** Every figure is added up by the database from recorded rows. */
export async function getDashboard(business?: BusinessSlug, months = 12): Promise<Dashboard> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("owner_dashboard", { p_business: business ?? null, p_months: months });
  if (error) throw new Error(`Database: ${error.message}`);
  return data as Dashboard;
}

export interface StoreDashboard {
  sales: { total: number; today: number; month: number; refunded: number; cod_to_collect: number };
  orders: Record<"total" | "today" | "awaiting_payment" | "pending" | "processing" | "shipping" | "delivered" | "cancellation_requested" | "cancelled", number>;
  customers: number;
  products: { total: number; published: number; draft: number };
  stock: { low: number; out: number };
  enquiries: number;
  reviews_waiting: number;
  months: { month: string; sales: number; orders: number }[];
  best_sellers: { product_id: string; name: string; quantity: number; revenue: number }[];
  low_stock: { id: string; product_id: string; product: string; variant: string; sku: string; stock: number; low_stock_threshold: number }[];
}

/** The Eco Plates online store: sales, orders and stock, counted by the database from real orders. */
export async function getStoreDashboard(months = 12): Promise<StoreDashboard> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("eco_dashboard", { p_months: months });
  if (error) throw new Error(`Database: ${error.message}`);
  return data as StoreDashboard;
}

/** "2026-12" as "Dec 2026" in the reader's language. */
export async function monthName() {
  const format = new Intl.DateTimeFormat(`${await getLocale()}-IN`, { month: "short", year: "numeric", timeZone: "UTC" });
  return (month: string) => format.format(new Date(`${month}-01T00:00:00Z`));
}

/** Short amounts for a chart's axis: ₹12K, ₹1.5L. */
export async function axisMoney() {
  const format = new Intl.NumberFormat(`${await getLocale()}-IN`, { style: "currency", currency: "INR", notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 });
  return (value: number) => format.format(value);
}
