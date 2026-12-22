// Same as src/lib/razorpay.ts in the public site. The admin app is deployed on its own, so it keeps a copy: change both together.
/**
 * Razorpay, called only from the server. The key secret and webhook secret never leave it;
 * the browser receives the key id and an order id, which Razorpay Checkout needs.
 *
 * Kept free of framework imports so the signature checks can be tested on their own.
 * Docs: https://razorpay.com/docs/payments/server-integration/nodejs/integration-steps/
 */
import { createHmac, timingSafeEqual } from "node:crypto";

// For automated tests against a stand-in. Leave unset everywhere else.
const apiBase = (process.env.RAZORPAY_API_BASE || "https://api.razorpay.com").replace(/\/$/, "");

export const razorpayKeyId = process.env.RAZORPAY_KEY_ID?.trim() ?? "";
const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() ?? "";
const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? "";

/** True only when the website can take a real payment. */
export const isRazorpayConfigured = Boolean(/^rzp_(test|live)_\w+$/.test(razorpayKeyId) && keySecret);
export const isRazorpayWebhookConfigured = Boolean(webhookSecret);

export class RazorpayError extends Error {
  constructor(public status: number, public code: string) {
    super(`Razorpay ${status} ${code}`);
  }
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  if (!isRazorpayConfigured) throw new RazorpayError(0, "NOT_CONFIGURED");
  const response = await fetch(`${apiBase}/v1${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${razorpayKeyId}:${keySecret}`).toString("base64")}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: { code?: string } } & T;
  // Only the error code is kept: responses can contain customer details.
  if (!response.ok) throw new RazorpayError(response.status, data.error?.code ?? "UNKNOWN");
  return data;
}

/** Rupees to paise, without floating-point surprises. */
export const toPaise = (rupees: number) => Math.round(rupees * 100);
export const fromPaise = (paise: number) => paise / 100;

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  status: "created" | "attempted" | "paid";
}

export interface RazorpayPayment {
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  error_description?: string | null;
}

export interface RazorpayRefund {
  id: string;
  payment_id: string;
  amount: number;
  status: "pending" | "processed" | "failed";
}

export function createOrder(amountRupees: number, receipt: string, notes: Record<string, string>) {
  return call<RazorpayOrder>("POST", "/orders", {
    amount: toPaise(amountRupees),
    currency: "INR",
    receipt: receipt.slice(0, 40),
    notes,
  });
}

export const fetchPayment = (paymentId: string) => call<RazorpayPayment>("GET", `/payments/${encodeURIComponent(paymentId)}`);

/** Needed only when automatic capture is off in the Razorpay dashboard. */
export const capturePayment = (paymentId: string, amountPaise: number) =>
  call<RazorpayPayment>("POST", `/payments/${encodeURIComponent(paymentId)}/capture`, { amount: amountPaise, currency: "INR" });

export const createRefund = (paymentId: string, amountRupees: number, notes: Record<string, string>) =>
  call<RazorpayRefund>("POST", `/payments/${encodeURIComponent(paymentId)}/refund`, { amount: toPaise(amountRupees), notes });

function safeEqual(expected: string, received: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(received, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The signature Checkout returns: HMAC-SHA256 of "order_id|payment_id" with the key secret. */
export function isValidCheckoutSignature(orderId: string, paymentId: string, signature: string, secret = keySecret): boolean {
  if (!secret || !orderId || !paymentId || !/^[a-f0-9]{64}$/.test(signature)) return false;
  return safeEqual(createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex"), signature);
}

/** Webhooks are signed over the exact raw body with the webhook secret. */
export function isValidWebhookSignature(rawBody: string, signature: string, secret = webhookSecret): boolean {
  if (!secret || !/^[a-f0-9]{64}$/.test(signature)) return false;
  return safeEqual(createHmac("sha256", secret).update(rawBody).digest("hex"), signature);
}
