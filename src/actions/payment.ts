"use server";

import { revalidatePath } from "next/cache";
import { getAccount } from "@/lib/auth";
import { confirmPayment, reportPaymentFailure, startPayment, type CheckoutDetails, type PaymentCaller } from "@/lib/payments";
import { createClient } from "@/lib/supabase/server";

// The steps themselves live in lib/payments.ts, shared with the mobile app's API (api/mobile/payments).

type Failure = { ok: false; code: string };

export type { CheckoutDetails };

async function caller(): Promise<PaymentCaller | null> {
  const account = await getAccount();
  if (account?.profile.status !== "active") return null;
  return { supabase: await createClient(), profile: account.profile };
}

/**
 * Opens a Razorpay order for exactly what the database says is due, and records it.
 * The amount is never taken from the browser.
 */
export async function startOnlinePayment(bookingId: string): Promise<{ ok: true; checkout: CheckoutDetails } | Failure> {
  const customer = await caller();
  if (!customer) return { ok: false, code: "NOT_ALLOWED" };
  return startPayment(customer, bookingId);
}

/**
 * Called after Checkout says the payment went through. Trusts nothing from the browser:
 * checks the signature with the key secret, then asks Razorpay for the payment itself.
 */
export async function confirmOnlinePayment(input: { orderId: string; paymentId: string; signature: string }): Promise<{ ok: true } | Failure> {
  const customer = await caller();
  if (!customer) return { ok: false, code: "NOT_ALLOWED" };
  const result = await confirmPayment(customer, input);
  if (result.changed) revalidatePath("/[locale]/dashboard", "layout");
  return result.ok ? { ok: true } : { ok: false, code: result.code };
}

/** Checkout reported a failed attempt. Recorded only if Razorpay agrees that it failed. */
export async function reportFailedPayment(input: { orderId: string; paymentId: string }): Promise<{ ok: true } | Failure> {
  const customer = await caller();
  if (!customer) return { ok: false, code: "NOT_ALLOWED" };
  const result = await reportPaymentFailure(customer, input);
  if (result.ok && result.changed) revalidatePath("/[locale]/dashboard", "layout");
  return result.ok ? { ok: true } : result;
}
