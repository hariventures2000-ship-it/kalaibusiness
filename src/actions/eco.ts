"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { getAccount } from "@/lib/auth";
import { databaseCode } from "@/lib/database-error";
import { getProduct, searchProducts } from "@/lib/eco/catalog";
import { emptyQuote, storePath, type CartItem, type ProductDetail, type Quote } from "@/lib/eco/types";
import { EMAIL, isPhone } from "@/lib/enquiry";
import type { FormState } from "@/lib/form";
import { isMailConfigured, sendEcoOrderEmails, sendEnquiryEmail } from "@/lib/mailer";
import {
  capturePayment, createOrder, fetchPayment, fromPaise, isRazorpayConfigured, isValidCheckoutSignature, razorpayKeyId,
  RazorpayError, toPaise,
} from "@/lib/razorpay";
import { takeRateLimit } from "@/lib/rate-limit";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient, createServiceClient } from "@/lib/supabase/server";

type Failure = { ok: false; code: string };
type Result<T = object> = ({ ok: true } & T) | Failure;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORDER = /^order_[A-Za-z0-9]{6,40}$/;
const PAYMENT = /^pay_[A-Za-z0-9]{6,40}$/;
const PINCODE = /^[1-9][0-9]{5}$/;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const clean = (value: unknown, max: number) => (typeof value === "string" ? value.replace(CONTROL, "").trim().slice(0, max) : "");

async function shopper() {
  const account = await getAccount();
  return account?.profile.status === "active" ? account : null;
}

const refresh = () => revalidatePath(`/[locale]${storePath()}`, "layout");

/** Accepts only well-formed cart lines, at most 60, so nothing odd reaches the database. */
function cleanItems(items: unknown): CartItem[] | null {
  if (!Array.isArray(items) || items.length > 60) return null;
  const out: CartItem[] = [];
  for (const item of items) {
    const { variant_id, quantity } = (item ?? {}) as Record<string, unknown>;
    if (typeof variant_id !== "string" || !UUID.test(variant_id) || !Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > 10000) return null;
    out.push({ variant_id, quantity: quantity as number });
  }
  return out;
}

const normaliseQuote = (data: unknown): Quote => {
  const q = data as Quote;
  const num = (value: unknown) => (value === null || value === undefined ? null : Number(value));
  return {
    ...q,
    subtotal: Number(q.subtotal), discount: Number(q.discount), shipping: Number(q.shipping), tax_total: Number(q.tax_total), total: Number(q.total),
    free_shipping_threshold: num(q.free_shipping_threshold),
    lines: q.lines.map((line) => ({
      ...line,
      unit_price: num(line.unit_price), compare_at_price: num(line.compare_at_price), gst_rate: num(line.gst_rate),
      discount: num(line.discount) ?? 0, taxable_amount: num(line.taxable_amount) ?? 0, tax_amount: num(line.tax_amount) ?? 0, line_total: num(line.line_total) ?? 0,
    })),
  };
};

const cleanCoupon = (value: unknown) => clean(value, 30).toUpperCase().replace(/[^A-Z0-9_-]/g, "") || null;
const cleanPin = (value: unknown) => {
  const pin = clean(value, 6);
  return PINCODE.test(pin) ? pin : null;
};

// ---------------------------------------------------------------- cart
/** Prices a guest cart kept in the browser. Nothing is saved. */
export async function quoteGuestCart(items: unknown, coupon?: string, pincode?: string): Promise<Result<{ quote: Quote }>> {
  if (!isSupabaseConfigured) return { ok: true, quote: emptyQuote };
  const list = cleanItems(items);
  if (!list) return { ok: false, code: "INVALID_INPUT" };
  if (!(await takeRateLimit("eco-quote", 120, 600))) return { ok: false, code: "RATE_LIMITED" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("eco_quote", { p_items: list, p_coupon: cleanCoupon(coupon), p_pincode: cleanPin(pincode) });
  return error ? { ok: false, code: databaseCode(error) } : { ok: true, quote: normaliseQuote(data) };
}

/** The signed-in shopper's saved cart, priced by the database. */
export async function quoteMyCart(coupon?: string, pincode?: string): Promise<Result<{ quote: Quote }>> {
  if (!(await shopper())) return { ok: false, code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("eco_cart_quote", { p_coupon: cleanCoupon(coupon), p_pincode: cleanPin(pincode) });
  return error ? { ok: false, code: databaseCode(error) } : { ok: true, quote: normaliseQuote(data) };
}

/** Sets one pack's quantity in the saved cart; 0 removes it. */
export async function setCartQuantity(variantId: string, quantity: number): Promise<Result> {
  if (!(await shopper())) return { ok: false, code: "NOT_ALLOWED" };
  if (!UUID.test(String(variantId)) || !Number.isInteger(quantity) || quantity < 0 || quantity > 10000) return { ok: false, code: "INVALID_INPUT" };
  if (!(await takeRateLimit("eco-cart", 120, 600))) return { ok: false, code: "RATE_LIMITED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("eco_cart_set", { p_variant: variantId, p_quantity: quantity });
  return error ? { ok: false, code: databaseCode(error) } : { ok: true };
}

export async function clearMyCart(): Promise<Result> {
  const account = await shopper();
  if (!account) return { ok: false, code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("eco_cart_items").delete().eq("user_id", account.profile.id);
  return error ? { ok: false, code: databaseCode(error) } : { ok: true };
}

/** After sign-in, moves the guest cart into the account. The same pack is never listed twice. */
export async function mergeGuestCart(items: unknown): Promise<Result> {
  if (!(await shopper())) return { ok: false, code: "NOT_ALLOWED" };
  const list = cleanItems(items);
  if (!list) return { ok: false, code: "INVALID_INPUT" };
  if (list.length === 0) return { ok: true };
  const supabase = await createClient();
  const { error } = await supabase.rpc("eco_cart_merge", { p_items: list });
  return error ? { ok: false, code: databaseCode(error) } : { ok: true };
}

/** The product behind a card's quick view. Public catalogue data only. */
export async function previewProduct(slug: string): Promise<ProductDetail | null> {
  if (typeof slug !== "string" || !/^[a-z0-9-]{1,100}$/.test(slug)) return null;
  return getProduct(slug);
}

/** Up to six matching products, for the search box. */
export async function suggestProducts(query: string): Promise<{ slug: string; name: string; category: string; image: string | null }[]> {
  const q = clean(query, 100);
  if (q.length < 2) return [];
  if (!(await takeRateLimit("eco-suggest", 120, 600))) return [];
  const { items } = await searchProducts({ q, limit: 6 });
  return items.map((item) => ({ slug: item.slug, name: item.name_en, category: item.category_name, image: item.image_path }));
}

// ---------------------------------------------------------------- wishlist
export async function toggleWishlist(productId: string): Promise<Result<{ saved: boolean }>> {
  const account = await shopper();
  if (!account) return { ok: false, code: "SIGN_IN_REQUIRED" };
  if (!UUID.test(String(productId))) return { ok: false, code: "INVALID_INPUT" };
  if (!(await takeRateLimit("eco-wishlist", 60, 600, account.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  const supabase = await createClient();
  const { data: removed, error } = await supabase.from("eco_wishlist_items").delete().eq("user_id", account.profile.id).eq("product_id", productId).select("product_id");
  if (error) return { ok: false, code: databaseCode(error) };
  if (removed.length) {
    refresh();
    return { ok: true, saved: false };
  }
  const { error: addError } = await supabase.from("eco_wishlist_items").insert({ product_id: productId, user_id: account.profile.id });
  if (addError) return { ok: false, code: databaseCode(addError) };
  refresh();
  return { ok: true, saved: true };
}

// ---------------------------------------------------------------- addresses
const addressSchema = z.object({
  id: z.string().optional().transform((value) => value || null).refine((value) => value === null || UUID.test(value), "required"),
  full_name: z.string().transform((value) => clean(value, 80)).pipe(z.string().min(2, "name")),
  phone: z.string().transform((value) => clean(value, 24)).refine(isPhone, "phone"),
  line1: z.string().transform((value) => clean(value, 160)).pipe(z.string().min(3, "required")),
  line2: z.string().optional().transform((value) => clean(value, 160) || null),
  city: z.string().transform((value) => clean(value, 60)).pipe(z.string().min(2, "required")),
  district: z.string().optional().transform((value) => clean(value, 60) || null),
  state: z.string().transform((value) => clean(value, 60)).pipe(z.string().min(2, "required")),
  postal_code: z.string().transform((value) => clean(value, 6)).refine((value) => PINCODE.test(value), "pincode"),
  kind: z.enum(["home", "work", "other"]).catch("home"),
  is_default: z.string().optional().transform((value) => value === "on"),
});

export async function saveAddress(_: FormState, form: FormData): Promise<FormState & { id?: string }> {
  const account = await shopper();
  if (!account) return { code: "NOT_ALLOWED" };
  const result = addressSchema.safeParse(Object.fromEntries(form));
  if (!result.success) {
    const errors: Record<string, string> = {};
    for (const issue of result.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return { code: "CHECK_FIELDS", errors };
  }
  if (!(await takeRateLimit("eco-address", 30, 600, account.profile.id))) return { code: "RATE_LIMITED" };
  const { id, ...values } = result.data;
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("eco_addresses").update(values).eq("id", id).eq("user_id", account.profile.id).select("id").maybeSingle()
    : await supabase.from("eco_addresses").insert({ ...values, user_id: account.profile.id }).select("id").maybeSingle();
  if (error) return { code: databaseCode(error) };
  if (!data) return { code: "NOT_FOUND" };
  revalidatePath("/[locale]/dashboard", "layout");
  return { ok: true, id: data.id };
}

export async function deleteAddress(id: string): Promise<Result> {
  const account = await shopper();
  if (!account || !UUID.test(String(id))) return { ok: false, code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("eco_addresses").delete().eq("id", id).eq("user_id", account.profile.id);
  if (error) return { ok: false, code: databaseCode(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  return { ok: true };
}

export async function makeDefaultAddress(id: string): Promise<Result> {
  const account = await shopper();
  if (!account || !UUID.test(String(id))) return { ok: false, code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("eco_addresses").update({ is_default: true }).eq("id", id).eq("user_id", account.profile.id);
  if (error) return { ok: false, code: databaseCode(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  return { ok: true };
}

// ---------------------------------------------------------------- checkout
export interface EcoCheckout {
  key: string;
  orderId: string;
  amount: number;
  currency: "INR";
  description: string;
  prefill: { name: string; email: string; contact: string };
}

function providerFailure(error: unknown): Failure {
  if (error instanceof RazorpayError) console.error("[eco-payments] Razorpay:", error.status, error.code);
  else console.error("[eco-payments]", (error as Error).message);
  return { ok: false, code: "PAYMENT_PROVIDER_ERROR" };
}

/** Emails are best effort: the order is already saved, so a mail problem never undoes it. */
async function emailOrder(number: string, kind: "placed" | "paid") {
  if (!isMailConfigured()) return;
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("eco_orders").select("number, total, contact_email, payment_method, shipping_address").eq("number", number).maybeSingle();
    if (!data?.contact_email) return;
    const locale = (await getLocale()) === "ta" ? "ta" : "en";
    await sendEcoOrderEmails({
      locale, kind, number: data.number, total: Number(data.total), email: data.contact_email, method: data.payment_method,
      name: (data.shipping_address as { full_name?: string })?.full_name ?? "",
      url: `${(process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "")}/${locale}${storePath(`/orders/${data.number}`)}`,
    });
  } catch (problem) {
    console.error("[mail] Order email failed:", (problem as Error).message);
  }
}

/**
 * Places the order from the saved cart. The database prices it, takes the stock and empties
 * the cart in one step. Repeating the same request id returns the same order.
 */
export async function placeOrder(input: { request: string; addressId: string; method: "online" | "cod"; coupon?: string; notes?: string }): Promise<Result<{ number: string; orderId: string; status: string }>> {
  const account = await shopper();
  if (!account) return { ok: false, code: "SIGN_IN_REQUIRED" };
  const { request, addressId, method } = input ?? {};
  if (!UUID.test(String(request)) || !UUID.test(String(addressId)) || !["online", "cod"].includes(method)) return { ok: false, code: "INVALID_INPUT" };
  if (method === "online" && !isRazorpayConfigured) return { ok: false, code: "PAYMENT_NOT_CONFIGURED" };
  if (!(await takeRateLimit("eco-order", 10, 600, account.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("eco_place_order", {
    p_request: request, p_address: addressId, p_method: method, p_coupon: cleanCoupon(input.coupon), p_notes: clean(input.notes, 500) || null,
  });
  if (error) return { ok: false, code: databaseCode(error) };
  const order = data as { order_id: string; number: string; status: string };
  if (order.status === "confirmed") await emailOrder(order.number, "placed");
  revalidatePath("/[locale]/dashboard", "layout");
  return { ok: true, number: order.number, orderId: order.order_id, status: order.status };
}

/** Opens a Razorpay order for exactly the order's total, as the database recorded it. */
export async function startEcoPayment(orderId: string): Promise<Result<{ checkout: EcoCheckout }>> {
  const account = await shopper();
  if (!account) return { ok: false, code: "NOT_ALLOWED" };
  if (!UUID.test(String(orderId))) return { ok: false, code: "NOT_FOUND" };
  const service = createServiceClient();
  if (!isRazorpayConfigured || !service) return { ok: false, code: "PAYMENT_NOT_CONFIGURED" };
  if (!(await takeRateLimit("eco-payment-start", 10, 600, account.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  const supabase = await createClient();
  const { data: order } = await supabase
    .from("eco_orders").select("id, number, total, status, payment_status, payment_method, contact_phone").eq("id", orderId).maybeSingle();
  if (!order) return { ok: false, code: "NOT_FOUND" };
  if (order.payment_method !== "online" || !["pending_payment", "payment_failed"].includes(order.status) || order.payment_status === "paid") {
    return { ok: false, code: "PAYMENT_NOT_DUE" };
  }
  const amount = Number(order.total);
  let razorpayOrder;
  try {
    razorpayOrder = await createOrder(amount, order.number, { eco_order_id: order.id, number: order.number });
  } catch (problem) {
    return providerFailure(problem);
  }
  if (razorpayOrder.amount !== toPaise(amount) || razorpayOrder.currency !== "INR") return { ok: false, code: "PAYMENT_PROVIDER_ERROR" };
  const saved = await service.rpc("eco_save_payment_order", { p_order: order.id, p_customer: account.profile.id, p_provider_order: razorpayOrder.id, p_amount: amount });
  if (saved.error) return { ok: false, code: databaseCode(saved.error) };
  return {
    ok: true,
    checkout: {
      key: razorpayKeyId, orderId: razorpayOrder.id, amount: razorpayOrder.amount, currency: "INR",
      description: `Kalai Eco Plates ${order.number}`,
      prefill: { name: account.profile.full_name, email: account.profile.email ?? "", contact: order.contact_phone ?? account.profile.phone ?? "" },
    },
  };
}

/** Looked up as the customer, so nobody can complete someone else's payment. */
async function ownPayment(providerOrderId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("eco_payments").select("id, amount, status, order:eco_orders (number)").eq("provider_order_id", providerOrderId).maybeSingle();
  return data as { id: string; amount: number; status: string; order: { number: string } | null } | null;
}

/**
 * After Checkout reports success. Trusts nothing from the browser: checks the signature with
 * the key secret, then asks Razorpay for the payment itself before recording it.
 */
export async function confirmEcoPayment(input: { orderId: string; paymentId: string; signature: string }): Promise<Result<{ number: string }>> {
  const account = await shopper();
  if (!account) return { ok: false, code: "NOT_ALLOWED" };
  const { orderId, paymentId, signature } = input ?? {};
  if (!ORDER.test(String(orderId)) || !PAYMENT.test(String(paymentId))) return { ok: false, code: "PAYMENT_NOT_VERIFIED" };
  if (!(await takeRateLimit("eco-payment-confirm", 20, 600, account.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  if (!isValidCheckoutSignature(orderId, paymentId, String(signature))) return { ok: false, code: "PAYMENT_NOT_VERIFIED" };
  const record = await ownPayment(orderId);
  const service = createServiceClient();
  if (!record?.order || !service) return { ok: false, code: "NOT_FOUND" };
  if (record.status === "paid") return { ok: true, number: record.order.number };

  let payment;
  try {
    payment = await fetchPayment(paymentId);
    if (payment.order_id !== orderId || payment.currency !== "INR" || payment.amount !== toPaise(Number(record.amount))) return { ok: false, code: "PAYMENT_NOT_VERIFIED" };
    if (payment.status === "authorized") payment = await capturePayment(paymentId, payment.amount);
  } catch (problem) {
    return providerFailure(problem);
  }
  if (payment.status === "failed") {
    await service.rpc("eco_record_payment_failure", { p_provider_order: orderId, p_payment_id: paymentId, p_reason: payment.error_description ?? "failed" });
    return { ok: false, code: "PAYMENT_FAILED" };
  }
  if (payment.status !== "captured") return { ok: false, code: "PAYMENT_PENDING" };
  const { data, error } = await service.rpc("eco_record_payment", { p_provider_order: orderId, p_payment_id: paymentId, p_amount: fromPaise(payment.amount) });
  if (error) return { ok: false, code: databaseCode(error) };
  if (data === "recorded") await emailOrder(record.order.number, "paid");
  revalidatePath("/[locale]/dashboard", "layout");
  return { ok: true, number: record.order.number };
}

/** Checkout reported a failed attempt. Recorded only if Razorpay agrees. */
export async function reportEcoPaymentFailure(input: { orderId: string; paymentId: string }): Promise<Result> {
  const account = await shopper();
  if (!account) return { ok: false, code: "NOT_ALLOWED" };
  const { orderId, paymentId } = input ?? {};
  if (!ORDER.test(String(orderId)) || !PAYMENT.test(String(paymentId))) return { ok: false, code: "NOT_FOUND" };
  if (!(await takeRateLimit("eco-payment-failed", 20, 600, account.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  const record = await ownPayment(orderId);
  const service = createServiceClient();
  if (!record || !service || record.status !== "created") return { ok: true };
  try {
    const payment = await fetchPayment(paymentId);
    if (payment.order_id === orderId && payment.status === "failed") {
      await service.rpc("eco_record_payment_failure", { p_provider_order: orderId, p_payment_id: paymentId, p_reason: payment.error_description ?? "failed" });
    }
  } catch (problem) {
    return providerFailure(problem);
  }
  return { ok: true };
}

export async function cancelEcoOrder(orderId: string, reason: string): Promise<Result<{ result: string }>> {
  const account = await shopper();
  if (!account) return { ok: false, code: "NOT_ALLOWED" };
  if (!UUID.test(String(orderId))) return { ok: false, code: "NOT_FOUND" };
  if (!(await takeRateLimit("eco-cancel", 10, 600, account.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("eco_cancel_order", { p_order: orderId, p_reason: clean(reason, 300) || null });
  if (error) return { ok: false, code: databaseCode(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  refresh();
  return { ok: true, result: String(data) };
}

// ---------------------------------------------------------------- reviews
export async function submitReview(_: FormState, form: FormData): Promise<FormState> {
  const account = await shopper();
  if (!account) return { code: "SIGN_IN_REQUIRED" };
  const productId = String(form.get("product_id") ?? "");
  const rating = Number(form.get("rating"));
  const title = clean(form.get("title"), 120);
  const body = clean(form.get("body"), 2000);
  const errors: Record<string, string> = {};
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.rating = "rating";
  if (body.length < 5) errors.body = "reviewBody";
  if (!UUID.test(productId)) return { code: "NOT_FOUND" };
  if (Object.keys(errors).length) return { code: "CHECK_FIELDS", errors, values: { title, body } };
  if (!(await takeRateLimit("eco-review", 5, 3600, account.profile.id))) return { code: "RATE_LIMITED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("eco_submit_review", { p_product: productId, p_rating: rating, p_title: title || null, p_body: body });
  if (error) return { code: error.code === "23505" ? "REVIEW_EXISTS" : databaseCode(error), values: { title, body } };
  return { ok: true };
}

export async function reportReview(reviewId: string): Promise<Result> {
  const account = await shopper();
  if (!account) return { ok: false, code: "SIGN_IN_REQUIRED" };
  if (!UUID.test(String(reviewId))) return { ok: false, code: "NOT_FOUND" };
  if (!(await takeRateLimit("eco-report", 10, 3600, account.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("eco_report_review", { p_review: reviewId, p_reason: null });
  return error ? { ok: false, code: databaseCode(error) } : { ok: true };
}

// ---------------------------------------------------------------- newsletter and wholesale
export async function subscribeNewsletter(_: FormState, form: FormData): Promise<FormState> {
  if (form.get("website")) return { code: "GENERIC" }; // filled in only by bots
  const email = clean(form.get("email"), 254).toLowerCase();
  if (!EMAIL.test(email)) return { code: "CHECK_FIELDS", errors: { email: "email" }, values: { email } };
  const service = createServiceClient();
  if (!service) return { code: "NOT_CONFIGURED" };
  if (!(await takeRateLimit("eco-newsletter", 5, 3600))) return { code: "RATE_LIMITED" };
  const account = await shopper();
  const { error } = await service
    .from("eco_newsletter_subscribers")
    .upsert({ email, status: "subscribed", ...(account ? { user_id: account.profile.id } : {}) }, { onConflict: "email" });
  if (error) return { code: databaseCode(error) };
  return { ok: true };
}

const bulkSchema = z.object({
  name: z.string().transform((value) => clean(value, 80)).pipe(z.string().min(2, "name")),
  company: z.string().optional().transform((value) => clean(value, 120)),
  email: z.string().transform((value) => clean(value, 254).toLowerCase()).refine((value) => EMAIL.test(value), "email"),
  phone: z.string().transform((value) => clean(value, 24)).refine(isPhone, "phone"),
  business_type: z.string().optional().transform((value) => clean(value, 60)),
  products: z.string().transform((value) => clean(value, 600)).pipe(z.string().min(3, "required")),
  quantity: z.string().transform((value) => clean(value, 120)).pipe(z.string().min(1, "required")),
  location: z.string().transform((value) => clean(value, 160)).pipe(z.string().min(2, "required")),
  budget: z.string().optional().transform((value) => clean(value, 120)),
  needed_by: z.string().optional().transform((value) => clean(value, 10)).refine((value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value), "date"),
  message: z.string().optional().transform((value) => clean(value, 1500)),
});

/** Wholesale requests go to the owner's enquiry inbox, where they can be answered with a quotation. */
export async function sendBulkEnquiry(_: FormState, form: FormData): Promise<FormState> {
  if (form.get("website")) return { code: "GENERIC" };
  const raw = Object.fromEntries([...form.entries()].filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const result = bulkSchema.safeParse(raw);
  if (!result.success) {
    const errors: Record<string, string> = {};
    for (const issue of result.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return { code: "CHECK_FIELDS", errors, values: raw };
  }
  const service = createServiceClient();
  if (!service) return { code: "ENQUIRIES_OFF", values: raw };
  if (!(await takeRateLimit("eco-bulk", 5, 600))) return { code: "RATE_LIMITED", values: raw };
  const d = result.data;
  const account = await shopper();
  const message = [
    d.company && `Company: ${d.company}`,
    d.business_type && `Business type: ${d.business_type}`,
    `Products: ${d.products}`,
    `Estimated quantity: ${d.quantity}`,
    `Delivery location: ${d.location}`,
    d.needed_by && `Needed by: ${d.needed_by}`,
    d.budget && `Expected price range: ${d.budget}`,
    d.message && `\n${d.message}`,
  ].filter(Boolean).join("\n");
  const subject = `Bulk order${d.company ? ` from ${d.company}` : ""}`.slice(0, 120);
  const { error } = await service.from("customer_enquiries").insert({
    customer_id: account?.profile.id ?? null, business_slug: "kalai-eco-plates", kind: "quotation",
    name: d.name, email: d.email, phone: d.phone, subject, message: message.slice(0, 3000),
  });
  if (error) return { code: databaseCode(error), values: raw };
  if (isMailConfigured()) {
    await sendEnquiryEmail({ name: d.name, email: d.email, phone: d.phone, business: "kalai-eco-plates", subject, message }, true).catch((problem) =>
      console.error("[mail] Bulk enquiry email failed:", (problem as Error).message));
  }
  return { ok: true };
}
