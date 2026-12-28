import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { fromPaise, isRazorpayWebhookConfigured, isValidWebhookSignature } from "@/lib/razorpay";
import { createServiceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const MAX_BODY = 512_000;

interface Entity {
  id?: string;
  order_id?: string | null;
  payment_id?: string;
  amount?: number;
  status?: string;
  error_description?: string | null;
}

const reply = (status: number, result: string) => Response.json({ result }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Razorpay tells the website about payments and refunds here, including ones the customer's
 * browser never reported. Each event is checked against the webhook secret, stored once by
 * its id, and handled by database functions that are safe to repeat.
 */
export async function POST(request: NextRequest) {
  const service = createServiceClient();
  if (!isRazorpayWebhookConfigured || !service) return reply(503, "not_configured");
  const raw = await request.text();
  if (raw.length > MAX_BODY) return reply(413, "too_large");
  if (!isValidWebhookSignature(raw, request.headers.get("x-razorpay-signature") ?? "")) return reply(400, "bad_signature");

  let event: { event?: string; payload?: { payment?: { entity?: Entity }; refund?: { entity?: Entity }; order?: { entity?: Entity } } };
  try {
    event = JSON.parse(raw);
  } catch {
    return reply(400, "bad_body");
  }
  const type = String(event.event ?? "").slice(0, 60);
  const eventId = (request.headers.get("x-razorpay-event-id") ?? createHash("sha256").update(raw).digest("hex")).slice(0, 100);
  const payment = event.payload?.payment?.entity;
  const refund = event.payload?.refund?.entity;

  // Only identifiers and amounts are kept, not the customer's contact details.
  const summary = {
    payment: payment && { id: payment.id, order_id: payment.order_id, amount: payment.amount, status: payment.status },
    refund: refund && { id: refund.id, payment_id: refund.payment_id, amount: refund.amount, status: refund.status },
  };
  const { error: stored } = await service.from("payment_webhook_events").insert({ event_id: eventId, event_type: type, payload: summary });
  if (stored?.code === "23505") return reply(200, "duplicate");
  if (stored) {
    console.error("[webhook] Could not store event:", stored.code);
    return reply(500, "retry");
  }

  let result = "ignored";
  let failed = false;
  const run = async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await service.rpc(fn, args);
    // An order or refund this website did not create is not an error.
    if (error && error.message !== "NOT_FOUND") {
      console.error("[webhook]", fn, error.message);
      failed = true;
      return "error";
    }
    return error ? "unknown" : String(data ?? "done");
  };

  // Travel bookings first; anything the travel side does not know may belong to the Eco Plates store.
  const either = async (travel: [string, Record<string, unknown>], eco: [string, Record<string, unknown>]) => {
    const first = await run(...travel);
    return first === "unknown" ? run(...eco) : first;
  };
  if ((type === "payment.captured" || type === "order.paid") && payment?.id && payment.order_id && payment.status === "captured") {
    const amount = fromPaise(Number(payment.amount));
    result = await either(
      ["record_online_payment", { p_order_id: payment.order_id, p_payment_id: payment.id, p_amount: amount }],
      ["eco_record_payment", { p_provider_order: payment.order_id, p_payment_id: payment.id, p_amount: amount }],
    );
  } else if (type === "payment.failed" && payment?.id && payment.order_id) {
    const reason = payment.error_description ?? "failed";
    result = await either(
      ["record_payment_failure", { p_order_id: payment.order_id, p_payment_id: payment.id, p_reason: reason }],
      ["eco_record_payment_failure", { p_provider_order: payment.order_id, p_payment_id: payment.id, p_reason: reason }],
    );
  } else if ((type === "refund.processed" || type === "refund.failed") && refund?.id) {
    const status = type === "refund.processed" ? "processed" : "failed";
    result = await either(
      ["update_refund", { p_refund: null, p_provider_refund_id: refund.id, p_status: status, p_reason: null }],
      ["eco_update_refund", { p_refund: null, p_provider_refund_id: refund.id, p_status: status, p_reason: null }],
    );
  }

  if (failed) {
    // Razorpay retries failed deliveries; let it, by forgetting this one.
    await service.from("payment_webhook_events").delete().eq("event_id", eventId);
    return reply(500, "retry");
  }
  await service.from("payment_webhook_events").update({ processed_at: new Date().toISOString(), result: result.slice(0, 300) }).eq("event_id", eventId);
  return reply(200, result);
}
