import "server-only";
import { databaseCode } from "@/lib/database-error";
import { storePath } from "@/lib/eco/types";
import { isMailConfigured, sendEcoOrderEmails } from "@/lib/mailer";
import type { PaymentCaller, PaymentFailure } from "@/lib/payments";
import {
  capturePayment, createOrder, fetchPayment, fromPaise, isRazorpayConfigured, isValidCheckoutSignature, razorpayKeyId,
  RazorpayError, toPaise,
} from "@/lib/razorpay";
import { takeRateLimit } from "@/lib/rate-limit";
import { createServiceClient } from "@/lib/supabase/server";

/**
 * Kalai Eco Plates checkout and Razorpay steps, shared by the website's server actions
 * (src/actions/eco.ts, cookie session) and the mobile apps' route (src/app/api/mobile/eco,
 * Supabase access token). The caller's client acts as the signed-in customer, so row level
 * security applies; only the payment records use the service client, as before.
 */

type Result<T = object> = ({ ok: true } & T) | PaymentFailure;
type Locale = "en" | "ta";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORDER = /^order_[A-Za-z0-9]{6,40}$/;
const PAYMENT = /^pay_[A-Za-z0-9]{6,40}$/;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const clean = (value: unknown, max: number) => (typeof value === "string" ? value.replace(CONTROL, "").trim().slice(0, max) : "");
export const cleanCoupon = (value: unknown) => clean(value, 30).toUpperCase().replace(/[^A-Z0-9_-]/g, "") || null;

export interface EcoCheckout {
  key: string;
  orderId: string;
  amount: number;
  currency: "INR";
  description: string;
  prefill: { name: string; email: string; contact: string };
}

function providerFailure(error: unknown): PaymentFailure {
  if (error instanceof RazorpayError) console.error("[eco-payments] Razorpay:", error.status, error.code);
  else console.error("[eco-payments]", (error as Error).message);
  return { ok: false, code: "PAYMENT_PROVIDER_ERROR" };
}

/** Emails are best effort: the order is already saved, so a mail problem never undoes it. */
async function emailOrder(caller: PaymentCaller, number: string, kind: "placed" | "paid", locale: Locale) {
  if (!isMailConfigured()) return;
  try {
    const { data } = await caller.supabase
      .from("eco_orders").select("number, total, contact_email, payment_method, shipping_address").eq("number", number).maybeSingle();
    if (!data?.contact_email) return;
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
export async function placeEcoOrder(
  caller: PaymentCaller,
  input: { request: string; addressId: string; method: string; coupon?: unknown; notes?: unknown },
  locale: Locale,
): Promise<Result<{ number: string; orderId: string; status: string }>> {
  const { request, addressId, method } = input ?? {};
  if (!UUID.test(String(request)) || !UUID.test(String(addressId)) || !["online", "cod"].includes(method)) return { ok: false, code: "INVALID_INPUT" };
  if (method === "online" && !isRazorpayConfigured) return { ok: false, code: "PAYMENT_NOT_CONFIGURED" };
  if (!(await takeRateLimit("eco-order", 10, 600, caller.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  const { data, error } = await caller.supabase.rpc("eco_place_order", {
    p_request: request, p_address: addressId, p_method: method, p_coupon: cleanCoupon(input.coupon), p_notes: clean(input.notes, 500) || null,
  });
  if (error) return { ok: false, code: databaseCode(error) };
  const order = data as { order_id: string; number: string; status: string };
  if (order.status === "confirmed") await emailOrder(caller, order.number, "placed", locale);
  return { ok: true, number: order.number, orderId: order.order_id, status: order.status };
}

/** Opens a Razorpay order for exactly the order's total, as the database recorded it. */
export async function startEcoPayment(caller: PaymentCaller, orderId: string): Promise<Result<{ checkout: EcoCheckout }>> {
  if (!UUID.test(String(orderId))) return { ok: false, code: "NOT_FOUND" };
  const service = createServiceClient();
  if (!isRazorpayConfigured || !service) return { ok: false, code: "PAYMENT_NOT_CONFIGURED" };
  if (!(await takeRateLimit("eco-payment-start", 10, 600, caller.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  const { data: order } = await caller.supabase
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
  const saved = await service.rpc("eco_save_payment_order", { p_order: order.id, p_customer: caller.profile.id, p_provider_order: razorpayOrder.id, p_amount: amount });
  if (saved.error) return { ok: false, code: databaseCode(saved.error) };
  return {
    ok: true,
    checkout: {
      key: razorpayKeyId, orderId: razorpayOrder.id, amount: razorpayOrder.amount, currency: "INR",
      description: `Kalai Eco Plates ${order.number}`,
      prefill: { name: caller.profile.full_name, email: caller.profile.email ?? "", contact: order.contact_phone ?? caller.profile.phone ?? "" },
    },
  };
}

/** Looked up as the customer, so nobody can complete someone else's payment. */
async function ownPayment(caller: PaymentCaller, providerOrderId: string) {
  const { data } = await caller.supabase
    .from("eco_payments").select("id, amount, status, order:eco_orders (number)").eq("provider_order_id", providerOrderId).maybeSingle();
  return data as { id: string; amount: number; status: string; order: { number: string } | null } | null;
}

/**
 * After Checkout reports success. Trusts nothing from the client: checks the signature with
 * the key secret, then asks Razorpay for the payment itself before recording it.
 * `changed` is true when this call recorded the payment.
 */
export async function confirmEcoPayment(
  caller: PaymentCaller,
  input: { orderId: string; paymentId: string; signature: string },
  locale: Locale,
): Promise<Result<{ number: string; changed: boolean }>> {
  const { orderId, paymentId, signature } = input ?? {};
  if (!ORDER.test(String(orderId)) || !PAYMENT.test(String(paymentId))) return { ok: false, code: "PAYMENT_NOT_VERIFIED" };
  if (!(await takeRateLimit("eco-payment-confirm", 20, 600, caller.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  if (!isValidCheckoutSignature(orderId, paymentId, String(signature))) return { ok: false, code: "PAYMENT_NOT_VERIFIED" };
  const record = await ownPayment(caller, orderId);
  const service = createServiceClient();
  if (!record?.order || !service) return { ok: false, code: "NOT_FOUND" };
  if (record.status === "paid") return { ok: true, number: record.order.number, changed: false };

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
  if (data === "recorded") await emailOrder(caller, record.order.number, "paid", locale);
  return { ok: true, number: record.order.number, changed: true };
}

/** Checkout reported a failed attempt. Recorded only if Razorpay agrees. */
export async function reportEcoPaymentFailure(caller: PaymentCaller, input: { orderId: string; paymentId: string }): Promise<Result> {
  const { orderId, paymentId } = input ?? {};
  if (!ORDER.test(String(orderId)) || !PAYMENT.test(String(paymentId))) return { ok: false, code: "NOT_FOUND" };
  if (!(await takeRateLimit("eco-payment-failed", 20, 600, caller.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  const record = await ownPayment(caller, orderId);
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
