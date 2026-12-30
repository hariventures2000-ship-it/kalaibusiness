import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Profile } from "@/lib/auth";
import { databaseCode } from "@/lib/database-error";
import {
  capturePayment, createOrder, fetchPayment, fromPaise, isRazorpayConfigured, isValidCheckoutSignature,
  razorpayKeyId, RazorpayError, toPaise,
} from "@/lib/razorpay";
import { takeRateLimit } from "@/lib/rate-limit";
import { createServiceClient } from "@/lib/supabase/server";

/**
 * Online payment steps shared by the website's server actions and the mobile app's API.
 * The caller passes a Supabase client acting as the signed-in customer (cookie or bearer token),
 * so row rules decide what they can reach. Amounts always come from the database, and every
 * payment is checked with Razorpay using the key secret, which never leaves the server.
 */

export type PaymentFailure = { ok: false; code: string };

/** Everything Razorpay Checkout needs on the customer's device. No secrets. */
export interface CheckoutDetails {
  key: string;
  orderId: string;
  amount: number;
  currency: "INR";
  description: string;
  prefill: { name: string; email: string; contact: string };
}

export interface PaymentCaller {
  supabase: SupabaseClient;
  profile: Pick<Profile, "id" | "full_name" | "email" | "phone">;
}

const ORDER = /^order_[A-Za-z0-9]{6,40}$/;
const PAYMENT = /^pay_[A-Za-z0-9]{6,40}$/;

function providerFailure(error: unknown): PaymentFailure {
  if (error instanceof RazorpayError) console.error("[payments] Razorpay:", error.status, error.code);
  else console.error("[payments]", (error as Error).message);
  return { ok: false, code: "PAYMENT_PROVIDER_ERROR" };
}

/** Opens a Razorpay order for exactly what the database says is due, and records it. */
export async function startPayment(caller: PaymentCaller, bookingId: string): Promise<{ ok: true; checkout: CheckoutDetails } | PaymentFailure> {
  if (!z.uuid().safeParse(bookingId).success) return { ok: false, code: "NOT_FOUND" };
  const service = createServiceClient();
  if (!isRazorpayConfigured || !service) return { ok: false, code: "PAYMENT_NOT_CONFIGURED" };
  if (!(await takeRateLimit("payment-start", 10, 600, caller.profile.id))) return { ok: false, code: "RATE_LIMITED" };

  const { supabase, profile } = caller;
  // Row rules return only this customer's own booking.
  const { data: booking } = await supabase.from("bookings").select("id, reference, contact_phone").eq("id", bookingId).maybeSingle();
  if (!booking) return { ok: false, code: "NOT_FOUND" };
  const { data: summary, error } = await supabase.rpc("payment_summary", { p_booking: bookingId });
  if (error) return { ok: false, code: databaseCode(error) };
  const due = (summary as { due_online: number | null }).due_online;
  if (due == null || Number(due) <= 0) return { ok: false, code: "PAYMENT_NOT_DUE" };

  let order;
  try {
    order = await createOrder(Number(due), booking.reference, { booking_id: booking.id, reference: booking.reference });
  } catch (problem) {
    return providerFailure(problem);
  }
  if (order.amount !== toPaise(Number(due)) || order.currency !== "INR") return { ok: false, code: "PAYMENT_PROVIDER_ERROR" };
  const saved = await service.rpc("save_payment_order", {
    p_booking: booking.id, p_customer: profile.id, p_order_id: order.id, p_amount: Number(due),
  });
  if (saved.error) return { ok: false, code: databaseCode(saved.error) };

  return {
    ok: true,
    checkout: {
      key: razorpayKeyId,
      orderId: order.id,
      amount: order.amount,
      currency: "INR",
      description: `Kalai Travels ${booking.reference}`,
      prefill: { name: profile.full_name, email: profile.email ?? "", contact: booking.contact_phone ?? profile.phone ?? "" },
    },
  };
}

/** Looks the order up as the customer, so nobody can complete someone else's payment. */
async function ownOrder(supabase: SupabaseClient, orderId: string) {
  const { data } = await supabase.from("payment_orders").select("id, amount, status").eq("provider_order_id", orderId).maybeSingle();
  return data;
}

/**
 * Called after Checkout says the payment went through. Trusts nothing from the device:
 * checks the signature with the key secret, then asks Razorpay for the payment itself.
 * `changed` is true when the database was updated.
 */
export async function confirmPayment(
  caller: PaymentCaller,
  input: { orderId: string; paymentId: string; signature: string },
): Promise<{ ok: true; changed: boolean } | (PaymentFailure & { changed?: boolean })> {
  const { orderId, paymentId, signature } = input ?? {};
  if (!ORDER.test(String(orderId)) || !PAYMENT.test(String(paymentId))) return { ok: false, code: "PAYMENT_NOT_VERIFIED" };
  if (!(await takeRateLimit("payment-confirm", 20, 600, caller.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  if (!isValidCheckoutSignature(orderId, paymentId, String(signature))) return { ok: false, code: "PAYMENT_NOT_VERIFIED" };

  const order = await ownOrder(caller.supabase, orderId);
  const service = createServiceClient();
  if (!order || !service) return { ok: false, code: "NOT_FOUND" };
  if (order.status === "paid") return { ok: true, changed: false };

  let payment;
  try {
    payment = await fetchPayment(paymentId);
    if (payment.order_id !== orderId || payment.currency !== "INR" || payment.amount !== toPaise(Number(order.amount))) {
      return { ok: false, code: "PAYMENT_NOT_VERIFIED" };
    }
    // Only needed when automatic capture is switched off in Razorpay.
    if (payment.status === "authorized") payment = await capturePayment(paymentId, payment.amount);
  } catch (problem) {
    return providerFailure(problem);
  }
  if (payment.status === "failed") {
    await service.rpc("record_payment_failure", { p_order_id: orderId, p_payment_id: paymentId, p_reason: payment.error_description ?? "failed" });
    return { ok: false, code: "PAYMENT_FAILED", changed: true };
  }
  // Not finished yet: the webhook records it when Razorpay does.
  if (payment.status !== "captured") return { ok: false, code: "PAYMENT_PENDING" };

  const { error } = await service.rpc("record_online_payment", { p_order_id: orderId, p_payment_id: paymentId, p_amount: fromPaise(payment.amount) });
  if (error) return { ok: false, code: databaseCode(error) };
  return { ok: true, changed: true };
}

/** Checkout reported a failed attempt. Recorded only if Razorpay agrees that it failed. */
export async function reportPaymentFailure(
  caller: PaymentCaller,
  input: { orderId: string; paymentId: string },
): Promise<{ ok: true; changed: boolean } | PaymentFailure> {
  const { orderId, paymentId } = input ?? {};
  if (!ORDER.test(String(orderId)) || !PAYMENT.test(String(paymentId))) return { ok: false, code: "NOT_FOUND" };
  if (!(await takeRateLimit("payment-failed", 20, 600, caller.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  const order = await ownOrder(caller.supabase, orderId);
  const service = createServiceClient();
  if (!order || !service || order.status !== "created") return { ok: true, changed: false };
  try {
    const payment = await fetchPayment(paymentId);
    if (payment.order_id === orderId && payment.status === "failed") {
      await service.rpc("record_payment_failure", { p_order_id: orderId, p_payment_id: paymentId, p_reason: payment.error_description ?? "failed" });
      return { ok: true, changed: true };
    }
  } catch (problem) {
    return providerFailure(problem);
  }
  return { ok: true, changed: false };
}
