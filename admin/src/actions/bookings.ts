"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkOwner } from "@/lib/access";
import { databaseCode } from "@/lib/database-error";
import { failed, field, parseForm, type FormState } from "@/lib/form";
import { createRefund, isRazorpayConfigured, RazorpayError } from "@/lib/razorpay";
import { takeRateLimit } from "@/lib/rate-limit";
import { createClient, createServiceClient } from "@/lib/supabase/server";

/**
 * Every change to a booking is one database function, which checks the caller's permission,
 * the booking's status, and that the vehicle and driver are free, all in one step.
 */
async function call(name: string, args: Record<string, unknown>, form: FormData): Promise<FormState> {
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc(name, args);
  if (error) return failed(form, databaseCode(error));
  revalidatePath("/", "layout");
  return { ok: true };
}

const only = z.object({ booking: field.uuid });

export async function confirmBooking(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only, form);
  return state ?? call("confirm_booking", { p_booking: data.booking }, form);
}

export async function rejectBooking(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ reason: field.optional(300) }), form);
  return state ?? call("reject_booking", { p_booking: data.booking, p_reason: data.reason }, form);
}

export async function cancelBooking(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ reason: field.optional(300) }), form);
  return state ?? call("cancel_booking", { p_booking: data.booking, p_reason: data.reason }, form);
}

export async function assignBooking(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ vehicle: field.uuid, driver: field.optionalUuid }), form);
  return state ?? call("assign_booking", { p_booking: data.booking, p_vehicle: data.vehicle, p_driver: data.driver }, form);
}

export async function moveTrip(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ status: z.enum(["trip_started", "trip_completed"], "INVALID_STATUS") }), form);
  return state ?? call("set_trip_status", { p_booking: data.booking, p_status: data.status }, form);
}

export async function setFinalFare(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ amount: field.number(0, 10_000_000) }), form);
  return state ?? call("set_final_fare", { p_booking: data.booking, p_amount: data.amount }, form);
}

export async function recordCash(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ amount: field.number(1, 10_000_000), note: field.optional(200) }), form);
  return state ?? call("record_cash_payment", { p_booking: data.booking, p_amount: data.amount, p_note: data.note }, form);
}

/** A note only staff can read. */
export async function addNote(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ body: field.text(2, 1000) }), form);
  return state ?? call("add_booking_note", { p_booking: data.booking, p_body: data.body }, form);
}

/** Asks the customer for something missing; it appears on their booking and as a notification. */
export async function requestInfo(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ message: field.text(5, 280) }), form);
  return state ?? call("request_booking_info", { p_booking: data.booking, p_message: data.message }, form);
}

const overrides = ["pending", "confirmed", "cancelled", "rejected", "trip_completed"] as const;

/** Super admins only, with a reason the database keeps in the audit log. Never changes payments. */
export async function overrideBooking(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ status: z.enum(overrides, "required"), reason: field.text(10, 500) }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  return call("override_booking", { p_booking: data.booking, p_status: data.status, p_reason: data.reason }, form);
}

export async function declineCancellation(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ reason: field.optional(300) }), form);
  return state ?? call("decline_cancellation", { p_booking: data.booking, p_note: data.reason }, form);
}

/**
 * Refunds part or all of a payment. The database checks the amount against what was paid and
 * records the refund first; for online payments Razorpay is then asked to send the money back,
 * and its answer (now, or later through the webhook) settles the refund's status.
 */
export async function refundPayment(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ payment: field.uuid, amount: field.number(1, 10_000_000), reason: field.text(3, 300) }), form);
  if (state) return state;
  const account = await checkOwner();
  if (!account) return { code: "NOT_ALLOWED" };
  if (!(await takeRateLimit("refund", 20, 600, account.id))) return failed(form, "RATE_LIMITED");
  const supabase = await createClient();
  const { data: payment } = await supabase.from("payments").select("method").eq("id", data.payment).maybeSingle();
  if (!payment) return failed(form, "NOT_FOUND");
  const service = createServiceClient();
  // Online refunds need the provider, so check before anything is recorded.
  if (payment.method === "online" && (!isRazorpayConfigured || !service)) return failed(form, "PAYMENT_NOT_CONFIGURED");

  const { data: refund, error } = await supabase.rpc("request_refund", { p_payment: data.payment, p_amount: data.amount, p_reason: data.reason });
  if (error) return failed(form, databaseCode(error));
  const made = refund as { id: string; method: "cash" | "online"; provider_payment_id: string | null; amount: number };
  if (made.method === "online" && service) {
    try {
      if (!made.provider_payment_id) throw new RazorpayError(0, "NO_PAYMENT_ID");
      const sent = await createRefund(made.provider_payment_id, Number(made.amount), { refund_id: made.id });
      await service.rpc("update_refund", {
        p_refund: made.id, p_provider_refund_id: sent.id, p_status: sent.status === "processed" ? "processed" : sent.status === "failed" ? "failed" : "processing",
      });
    } catch (problem) {
      console.error("[refunds]", problem instanceof RazorpayError ? `${problem.status} ${problem.code}` : (problem as Error).message);
      await service.rpc("update_refund", { p_refund: made.id, p_provider_refund_id: null, p_status: "failed", p_reason: "The payment provider refused the refund." });
      revalidatePath("/", "layout");
      return { code: "REFUND_FAILED" };
    }
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
