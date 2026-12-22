"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAccount } from "@/lib/auth";
import { databaseCode } from "@/lib/database-error";
import {
  capturePayment, createOrder, fetchPayment, fromPaise, isRazorpayConfigured, isValidCheckoutSignature,
  razorpayKeyId, RazorpayError, toPaise,
} from "@/lib/razorpay";
import { takeRateLimit } from "@/lib/rate-limit";
import { createClient, createServiceClient } from "@/lib/supabase/server";

type Failure = { ok: false; code: string };

/** Everything Razorpay Checkout needs in the browser. No secrets. */
export interface CheckoutDetails {
  key: string;
  orderId: string;
  amount: number;
  currency: "INR";
  description: string;
  prefill: { name: string; email: string; contact: string };
}

const ORDER = /^order_[A-Za-z0-9]{6,40}$/;
const PAYMENT = /^pay_[A-Za-z0-9]{6,40}$/;

async function activeCustomer() {
  const account = await getAccount();
  return account?.profile.status === "active" ? account : null;
}

function providerFailure(error: unknown): Failure {
  if (error instanceof RazorpayError) console.error("[payments] Razorpay:", error.status, error.code);
  else console.error("[payments]", (error as Error).message);
  return { ok: false, code: "PAYMENT_PROVIDER_ERROR" };
}

/**
 * Opens a Razorpay order for exactly what the database says is due, and records it.
 * The amount is never taken from the browser.
 */
export async function startOnlinePayment(bookingId: string): Promise<{ ok: true; checkout: CheckoutDetails } | Failure> {
  const account = await activeCustomer();
  if (!account) return { ok: false, code: "NOT_ALLOWED" };
  if (!z.uuid().safeParse(bookingId).success) return { ok: false, code: "NOT_FOUND" };
  const service = createServiceClient();
  if (!isRazorpayConfigured || !service) return { ok: false, code: "PAYMENT_NOT_CONFIGURED" };
  if (!(await takeRateLimit("payment-start", 10, 600, account.profile.id))) return { ok: false, code: "RATE_LIMITED" };

  const supabase = await createClient();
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
    p_booking: booking.id, p_customer: account.profile.id, p_order_id: order.id, p_amount: Number(due),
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
      prefill: { name: account.profile.full_name, email: account.profile.email ?? "", contact: booking.contact_phone ?? account.profile.phone ?? "" },
    },
  };
}

/** Looks the order up as the customer, so nobody can complete someone else's payment. */
async function ownOrder(orderId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("payment_orders").select("id, amount, status").eq("provider_order_id", orderId).maybeSingle();
  return data;
}

/**
 * Called after Checkout says the payment went through. Trusts nothing from the browser:
 * checks the signature with the key secret, then asks Razorpay for the payment itself.
 */
export async function confirmOnlinePayment(input: { orderId: string; paymentId: string; signature: string }): Promise<{ ok: true } | Failure> {
  const account = await activeCustomer();
  if (!account) return { ok: false, code: "NOT_ALLOWED" };
  const { orderId, paymentId, signature } = input ?? {};
  if (!ORDER.test(String(orderId)) || !PAYMENT.test(String(paymentId))) return { ok: false, code: "PAYMENT_NOT_VERIFIED" };
  if (!(await takeRateLimit("payment-confirm", 20, 600, account.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  if (!isValidCheckoutSignature(orderId, paymentId, String(signature))) return { ok: false, code: "PAYMENT_NOT_VERIFIED" };

  const order = await ownOrder(orderId);
  const service = createServiceClient();
  if (!order || !service) return { ok: false, code: "NOT_FOUND" };
  if (order.status === "paid") return { ok: true };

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
    revalidatePath("/[locale]/dashboard", "layout");
    return { ok: false, code: "PAYMENT_FAILED" };
  }
  // Not finished yet: the webhook records it when Razorpay does.
  if (payment.status !== "captured") return { ok: false, code: "PAYMENT_PENDING" };

  const { error } = await service.rpc("record_online_payment", { p_order_id: orderId, p_payment_id: paymentId, p_amount: fromPaise(payment.amount) });
  if (error) return { ok: false, code: databaseCode(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  return { ok: true };
}

/** Checkout reported a failed attempt. Recorded only if Razorpay agrees that it failed. */
export async function reportFailedPayment(input: { orderId: string; paymentId: string }): Promise<{ ok: true } | Failure> {
  const account = await activeCustomer();
  if (!account) return { ok: false, code: "NOT_ALLOWED" };
  const { orderId, paymentId } = input ?? {};
  if (!ORDER.test(String(orderId)) || !PAYMENT.test(String(paymentId))) return { ok: false, code: "NOT_FOUND" };
  if (!(await takeRateLimit("payment-failed", 20, 600, account.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  const order = await ownOrder(orderId);
  const service = createServiceClient();
  if (!order || !service || order.status !== "created") return { ok: true };
  try {
    const payment = await fetchPayment(paymentId);
    if (payment.order_id === orderId && payment.status === "failed") {
      await service.rpc("record_payment_failure", { p_order_id: orderId, p_payment_id: paymentId, p_reason: payment.error_description ?? "failed" });
      revalidatePath("/[locale]/dashboard", "layout");
    }
  } catch (problem) {
    return providerFailure(problem);
  }
  return { ok: true };
}
