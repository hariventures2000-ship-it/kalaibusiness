/** Kalai Eco Plates in the owner portal: shared names, statuses and helpers. */

export const ECO = "kalai-eco-plates";

export const orderStatuses = [
  "pending_payment", "payment_failed", "confirmed", "processing", "packed", "shipped", "out_for_delivery",
  "delivered", "cancellation_requested", "cancelled", "refund_initiated", "refunded",
] as const;
export type OrderStatus = (typeof orderStatuses)[number];

/** The moves the database allows from each status (public.eco_set_order_status). Shown as buttons. */
export const nextStatuses: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ["cancelled"],
  payment_failed: ["cancelled"],
  confirmed: ["processing", "packed", "cancelled"],
  processing: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["out_for_delivery", "delivered"],
  out_for_delivery: ["delivered"],
  cancellation_requested: ["cancelled", "confirmed", "processing"],
  delivered: [], cancelled: [], refund_initiated: [], refunded: [],
};

/** Status names the shared Pill understands, so colours match the rest of the portal. */
export const orderTone: Record<string, string> = {
  pending_payment: "awaiting_payment", payment_failed: "payment_failed", confirmed: "confirmed", processing: "processing",
  packed: "processing", shipped: "in_progress", out_for_delivery: "in_progress", delivered: "completed",
  cancellation_requested: "cancellation_requested", cancelled: "cancelled", refund_initiated: "refund_pending", refunded: "refunded",
  unpaid: "pending",
};

export const stockReasons = ["restock", "correction", "damaged", "return"] as const;

export interface ShippingAddress {
  full_name?: string; phone?: string; line1?: string; line2?: string | null; city?: string; district?: string | null;
  state?: string; postal_code?: string; country?: string;
}

export const addressLines = (address: ShippingAddress | null) =>
  address ? [address.line1, address.line2, [address.city, address.district].filter(Boolean).join(", "), `${address.state ?? ""} ${address.postal_code ?? ""}`.trim()].filter(Boolean) as string[] : [];

/** The public website, for "view in store" links. Hidden when it is not set. */
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
export const storeLink = (path = "") => (siteUrl ? `${siteUrl}/en/businesses/${ECO}${path}` : "");

/** Turns a name into an address part: "Areca Round Plate 10 inch" → "areca-round-plate-10-inch". */
export const slugify = (value: string) =>
  value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90);

/** The current moment, for comparing dates on a page rendered on the server for this request. */
export const nowMs = () => Date.now();
