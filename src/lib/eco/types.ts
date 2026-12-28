/** Kalai Eco Plates: shapes shared by the store's pages, components and actions. */

export const STORE_PATH = "/businesses/kalai-eco-plates";
export const storePath = (path = "") => `${STORE_PATH}${path}`;

export interface CartItem {
  variant_id: string;
  quantity: number;
}

export type LineIssue = "UNAVAILABLE" | "OUT_OF_STOCK" | "BELOW_MINIMUM" | "ABOVE_MAXIMUM";

export interface QuoteLine {
  variant_id: string;
  product_id: string | null;
  product_name: string | null;
  product_name_ta: string | null;
  slug: string | null;
  variant_name: string | null;
  sku: string | null;
  image_path: string | null;
  unit_price: number | null;
  compare_at_price: number | null;
  quantity: number;
  gst_rate: number | null;
  stock: number;
  min_quantity: number | null;
  max_quantity: number | null;
  discount?: number;
  taxable_amount?: number;
  tax_amount?: number;
  line_total?: number;
  issue: LineIssue | null;
}

/** What the database says a cart costs. Never calculated in the browser. */
export interface Quote {
  lines: QuoteLine[];
  issues: { variant_id: string; code: LineIssue; stock: number }[];
  subtotal: number;
  discount: number;
  shipping: number;
  tax_total: number;
  total: number;
  prices_include_gst: boolean;
  coupon: { code: string; kind: string | null; error: string | null; free_shipping: boolean } | null;
  pincode: string | null;
  deliverable: boolean;
  delivery_days: number;
  cod_available: boolean;
  online_available: boolean;
  free_shipping_threshold: number | null;
  store_enabled: boolean;
}

export const emptyQuote: Quote = {
  lines: [], issues: [], subtotal: 0, discount: 0, shipping: 0, tax_total: 0, total: 0, prices_include_gst: true, coupon: null,
  pincode: null, deliverable: true, delivery_days: 5, cod_available: false, online_available: true, free_shipping_threshold: null, store_enabled: true,
};

export interface StoreSettings {
  store_enabled: boolean;
  announcement: string | null;
  hero_title: string | null;
  hero_text: string | null;
  hero_image_path: string | null;
  shipping_charge: number;
  free_shipping_threshold: number | null;
  online_payment_enabled: boolean;
  cod_enabled: boolean;
  cod_max_amount: number | null;
  prices_include_gst: boolean;
  restrict_pincodes: boolean;
  default_delivery_days: number;
  payment_window_minutes: number;
  return_window_days: number;
  legal_name: string | null;
  gstin: string | null;
  business_address: string | null;
  seller_state: string;
  invoice_prefix: string;
  support_email: string | null;
  support_phone: string | null;
}

export interface Category {
  id: string;
  parent_id: string | null;
  slug: string;
  name_en: string;
  name_ta: string | null;
  description: string | null;
  image_path: string | null;
  sort_order: number;
}

/** One product as listed in a grid. */
export interface ProductCard {
  id: string;
  slug: string;
  name_en: string;
  name_ta: string | null;
  short_description: string | null;
  category_slug: string;
  category_name: string;
  price: number;
  compare_at_price: number | null;
  in_stock: boolean;
  variant_count: number;
  single_variant_id: string | null;
  rating_average: number;
  rating_count: number;
  sold: number;
  image_path: string | null;
  is_featured: boolean;
  is_best_seller: boolean;
  is_new_arrival: boolean;
}

export interface Variant {
  id: string;
  sku: string;
  name: string;
  size: string | null;
  pack_size: number | null;
  price: number;
  compare_at_price: number | null;
  stock: number;
  min_quantity: number;
  max_quantity: number | null;
  weight_grams: number | null;
  dimensions: string | null;
  color: string | null;
  sort_order: number;
}

export interface ProductImage {
  id: string;
  variant_id: string | null;
  path: string;
  alt: string | null;
}

export interface ProductDetail {
  id: string;
  slug: string;
  name_en: string;
  name_ta: string | null;
  brand: string | null;
  short_description: string | null;
  description: string | null;
  material: string | null;
  product_type: string | null;
  eco_info: string | null;
  certifications: string | null;
  manufacturing: string | null;
  origin_country: string;
  specifications: string | null;
  hsn_code: string | null;
  gst_rate: number;
  is_featured: boolean;
  is_best_seller: boolean;
  is_new_arrival: boolean;
  rating_average: number;
  rating_count: number;
  published_at: string | null;
  updated_at: string;
  category: { slug: string; name_en: string; name_ta: string | null } | null;
  variants: Variant[];
  images: ProductImage[];
}

export interface Review {
  id: string;
  reviewer_name: string;
  rating: number;
  title: string | null;
  body: string;
  is_verified: boolean;
  created_at: string;
}

export interface Banner {
  id: string;
  placement: "hero" | "offer";
  title: string;
  subtitle: string | null;
  image_path: string | null;
  link_url: string | null;
  button_label: string | null;
}

export type OrderStatus =
  | "pending_payment" | "payment_failed" | "confirmed" | "processing" | "packed" | "shipped" | "out_for_delivery"
  | "delivered" | "cancellation_requested" | "cancelled" | "refund_initiated" | "refunded";
export type PaymentStatus = "unpaid" | "paid" | "failed" | "partially_refunded" | "refunded";

/** The steps a customer sees on an order, in order. */
export const orderSteps: OrderStatus[] = ["confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered"];

export interface Address {
  id: string;
  full_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  district: string | null;
  state: string;
  postal_code: string;
  country: string;
  kind: "home" | "work" | "other";
  is_default: boolean;
}

export interface OrderSummary {
  id: string;
  number: string;
  status: OrderStatus;
  payment_method: "online" | "cod";
  payment_status: PaymentStatus;
  total: number;
  created_at: string;
  item_count: number;
}

export interface OrderItem {
  id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name: string;
  variant_name: string;
  sku: string;
  hsn_code: string | null;
  image_path: string | null;
  unit_price: number;
  quantity: number;
  gst_rate: number;
  discount: number;
  taxable_amount: number;
  tax_amount: number;
  line_total: number;
}

export interface OrderDetail {
  id: string;
  number: string;
  status: OrderStatus;
  payment_method: "online" | "cod";
  payment_status: PaymentStatus;
  subtotal: number;
  discount: number;
  shipping: number;
  tax_total: number;
  total: number;
  prices_include_gst: boolean;
  coupon_code: string | null;
  shipping_address: Omit<Address, "id" | "kind" | "is_default">;
  contact_email: string | null;
  contact_phone: string | null;
  notes: string | null;
  expires_at: string | null;
  courier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  estimated_delivery: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  cancel_reason: string | null;
  cancelled_at: string | null;
  invoice_number: string | null;
  invoiced_at: string | null;
  created_at: string;
  items: OrderItem[];
  history: { status: OrderStatus; note: string | null; created_at: string }[];
  refunds: { amount: number; status: string; created_at: string }[];
}

export const SORTS = ["featured", "newest", "price_asc", "price_desc", "best_selling", "rating"] as const;
export type Sort = (typeof SORTS)[number];

export interface ShopQuery {
  q?: string;
  category?: string;
  min?: number;
  max?: number;
  inStock?: boolean;
  onSale?: boolean;
  material?: string;
  type?: string;
  sort?: Sort;
  page?: number;
}

/** Percentage off, rounded down so it never overstates the saving. */
export const percentOff = (price: number, compare: number | null) =>
  compare && compare > price ? Math.floor(((compare - price) / compare) * 100) : 0;
