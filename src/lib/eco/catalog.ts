import "server-only";
import { cache } from "react";
import { logDatabase } from "../database-error";
import { isSupabaseConfigured } from "../supabase/config";
import { createClient, createPublicClient } from "../supabase/server";
import {
  SORTS, type Address, type Banner, type Category, type OrderDetail, type OrderSummary, type ProductCard, type ProductDetail,
  type Review, type ShopQuery, type Sort, type StoreSettings,
} from "./types";

export const PAGE_SIZE = 24;

const defaults: StoreSettings = {
  store_enabled: true, announcement: null, hero_title: null, hero_text: null, hero_image_path: null, shipping_charge: 0,
  free_shipping_threshold: null, online_payment_enabled: true, cod_enabled: false, cod_max_amount: null, prices_include_gst: true,
  restrict_pincodes: false, default_delivery_days: 5, payment_window_minutes: 30, return_window_days: 7, legal_name: null, gstin: null,
  business_address: null, seller_state: "Tamil Nadu", invoice_prefix: "KEP", support_email: null, support_phone: null,
};

const numbers = <T extends object>(row: T, keys: (keyof T)[]): T => {
  const copy = { ...row };
  for (const key of keys) if (copy[key] !== null && copy[key] !== undefined) (copy as Record<keyof T, unknown>)[key] = Number(copy[key]);
  return copy;
};

/** Store settings, or safe defaults while the database is not set up. Cached for a minute. */
export const getStoreSettings = cache(async (): Promise<StoreSettings> => {
  if (!isSupabaseConfigured) return defaults;
  const { data, error } = await createPublicClient().from("eco_store_settings").select("*").maybeSingle();
  if (error || !data) {
    if (error) logDatabase("[eco] Settings unavailable:", error);
    return defaults;
  }
  return numbers(data as StoreSettings, ["shipping_charge", "free_shipping_threshold", "cod_max_amount"]);
});

export const getCategories = cache(async (): Promise<Category[]> => {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await createPublicClient()
    .from("eco_categories").select("id, parent_id, slug, name_en, name_ta, description, image_path, sort_order").order("sort_order").order("name_en");
  if (error) logDatabase("[eco] Categories unavailable:", error);
  return (data ?? []) as Category[];
});

export const getBanners = cache(async (): Promise<Banner[]> => {
  if (!isSupabaseConfigured) return [];
  const { data } = await createPublicClient()
    .from("eco_banners").select("id, placement, title, subtitle, image_path, link_url, button_label").order("sort_order");
  return (data ?? []) as Banner[];
});

const toCard = (row: Record<string, unknown>): ProductCard =>
  numbers(row as unknown as ProductCard, ["price", "compare_at_price", "rating_average", "sold"]);

export function readShopQuery(params: Record<string, string | string[] | undefined>): ShopQuery {
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 100) || undefined;
  };
  const money = (key: string) => {
    const value = Number(one(key));
    return Number.isFinite(value) && value >= 0 && value < 10_000_000 ? value : undefined;
  };
  const page = Number(one("page"));
  const sort = one("sort");
  return {
    q: one("q"),
    category: one("category")?.match(/^[a-z0-9-]{1,80}$/)?.[0],
    min: money("min"),
    max: money("max"),
    inStock: one("stock") === "1",
    onSale: one("sale") === "1",
    material: one("material"),
    type: one("type"),
    sort: SORTS.includes(sort as Sort) ? (sort as Sort) : undefined,
    page: Number.isInteger(page) && page > 1 && page < 1000 ? page : 1,
  };
}

/** Published products for a grid. Search, filters and sorting all run in the database. */
export async function searchProducts(query: ShopQuery & { featured?: boolean; newOnly?: boolean; limit?: number }): Promise<{ items: ProductCard[]; total: number }> {
  if (!isSupabaseConfigured) return { items: [], total: 0 };
  const limit = query.limit ?? PAGE_SIZE;
  const { data, error } = await createPublicClient().rpc("eco_search", {
    p_query: query.q ?? null, p_category: query.category ?? null, p_min: query.min ?? null, p_max: query.max ?? null,
    p_in_stock: query.inStock ?? false, p_on_sale: query.onSale ?? false, p_material: query.material ?? null, p_type: query.type ?? null,
    p_sort: query.sort ?? "featured", p_limit: limit, p_offset: ((query.page ?? 1) - 1) * limit,
    p_featured: query.featured ?? false, p_new: query.newOnly ?? false,
  });
  if (error) {
    logDatabase("[eco] Search failed:", error);
    return { items: [], total: 0 };
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return { items: rows.map(toCard), total: Number(rows[0]?.total ?? 0) };
}

/** Materials and product types in use, for the filters. */
export const getFilterOptions = cache(async (): Promise<{ materials: string[]; types: string[] }> => {
  if (!isSupabaseConfigured) return { materials: [], types: [] };
  const { data } = await createPublicClient().from("eco_products").select("material, product_type").eq("status", "published").limit(500);
  const distinct = (values: (string | null)[]) => [...new Set(values.filter((value): value is string => Boolean(value?.trim())).map((value) => value.trim()))].sort();
  return { materials: distinct((data ?? []).map((row) => row.material)), types: distinct((data ?? []).map((row) => row.product_type)) };
});

export const getProduct = cache(async (slug: string): Promise<ProductDetail | null> => {
  if (!isSupabaseConfigured || !/^[a-z0-9-]{1,100}$/.test(slug)) return null;
  const { data, error } = await createPublicClient()
    .from("eco_products")
    .select(`id, slug, name_en, name_ta, brand, short_description, description, material, product_type, eco_info, certifications, manufacturing,
      origin_country, specifications, hsn_code, gst_rate, is_featured, is_best_seller, is_new_arrival, rating_average, rating_count, published_at, updated_at,
      category:eco_categories!inner (slug, name_en, name_ta, is_active),
      variants:eco_product_variants (id, sku, name, size, pack_size, price, compare_at_price, stock, min_quantity, max_quantity, weight_grams, dimensions, color, sort_order),
      images:eco_product_images (id, variant_id, path, alt, sort_order, created_at)`)
    .eq("slug", slug)
    .maybeSingle();
  if (error) logDatabase("[eco] Product unavailable:", error);
  if (!data) return null;
  const row = data as unknown as ProductDetail & { category: ProductDetail["category"] & { is_active: boolean }; images: (ProductDetail["images"][number] & { sort_order: number; created_at: string })[] };
  if (!row.category?.is_active) return null;
  return {
    ...numbers(row, ["gst_rate", "rating_average"]),
    variants: row.variants.map((variant) => numbers(variant, ["price", "compare_at_price"])).sort((a, b) => a.sort_order - b.sort_order || a.price - b.price),
    images: [...row.images].sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)),
  };
});

export async function getReviews(productId: string, limit = 20): Promise<Review[]> {
  if (!isSupabaseConfigured) return [];
  const { data } = await createPublicClient()
    .from("eco_reviews").select("id, reviewer_name, rating, title, body, is_verified, created_at")
    .eq("product_id", productId).eq("status", "approved").order("created_at", { ascending: false }).limit(limit);
  return (data ?? []) as Review[];
}

/** Recent approved reviews across the store, for the homepage. */
export async function getRecentReviews(limit = 6): Promise<(Review & { product: { slug: string; name_en: string } | null })[]> {
  if (!isSupabaseConfigured) return [];
  const { data } = await createPublicClient()
    .from("eco_reviews").select("id, reviewer_name, rating, title, body, is_verified, created_at, product:eco_products (slug, name_en)")
    .eq("status", "approved").gte("rating", 4).order("created_at", { ascending: false }).limit(limit);
  return (data ?? []) as unknown as (Review & { product: { slug: string; name_en: string } | null })[];
}

// ---------------------------------------------------------------- signed-in shopper (row rules apply)
export async function getWishlistIds(): Promise<string[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("eco_wishlist_items").select("product_id");
  return (data ?? []).map((row) => row.product_id);
}

export async function getAddresses(): Promise<Address[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("eco_addresses").select("*").order("is_default", { ascending: false }).order("created_at");
  return (data ?? []) as Address[];
}

export async function getOrders(customerId: string, options: { status?: string[]; limit?: number } = {}): Promise<OrderSummary[]> {
  const supabase = await createClient();
  let query = supabase
    .from("eco_orders").select("id, number, status, payment_method, payment_status, total, created_at, items:eco_order_items (quantity)")
    .eq("customer_id", customerId).order("created_at", { ascending: false }).limit(options.limit ?? 50);
  if (options.status?.length) query = query.in("status", options.status);
  const { data } = await query;
  return (data ?? []).map(({ items, ...row }) => ({
    ...(row as Omit<OrderSummary, "item_count">),
    total: Number(row.total),
    item_count: (items as { quantity: number }[]).reduce((sum, item) => sum + item.quantity, 0),
  }));
}

/** One of the signed-in customer's orders, by its number. Row rules hide everyone else's. */
export async function getOrder(number: string): Promise<OrderDetail | null> {
  if (!/^KEP\d{6}-\d{5,}$/.test(number)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("eco_orders")
    .select(`*, items:eco_order_items (*), history:eco_order_status_history (status, note, created_at), refunds:eco_refunds (amount, status, created_at)`)
    .eq("number", number)
    .maybeSingle();
  if (!data) return null;
  const order = numbers(data as OrderDetail, ["subtotal", "discount", "shipping", "tax_total", "total"]);
  return {
    ...order,
    items: order.items.map((item) => numbers(item, ["unit_price", "gst_rate", "discount", "taxable_amount", "tax_amount", "line_total"])),
    history: [...order.history].sort((a, b) => a.created_at.localeCompare(b.created_at)),
    refunds: order.refunds.map((refund) => ({ ...refund, amount: Number(refund.amount) })),
  };
}
