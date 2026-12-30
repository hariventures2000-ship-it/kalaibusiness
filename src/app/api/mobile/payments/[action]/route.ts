import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import { getMobileAccount } from "@/lib/mobile-auth";
import { confirmPayment, reportPaymentFailure, startPayment } from "@/lib/payments";

export const runtime = "nodejs";

/**
 * Razorpay for the Kalai Travels mobile app, signed in with a Supabase access token
 * (Authorization: Bearer ...). The same steps as the website's payment actions:
 *
 *   POST /api/mobile/payments/start    { bookingId }                       -> { ok, checkout }
 *   POST /api/mobile/payments/confirm  { orderId, paymentId, signature }   -> { ok }
 *   POST /api/mobile/payments/failed   { orderId, paymentId }              -> { ok }
 *
 * Answers are { ok: false, code } on failure, with the same codes as the website.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  if (!["start", "confirm", "failed"].includes(action)) return Response.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });

  const signedIn = await getMobileAccount(request);
  if (!signedIn || signedIn.account.profile.status !== "active") return Response.json({ ok: false, code: "NOT_ALLOWED" }, { status: 401 });
  const caller = { supabase: signedIn.supabase, profile: signedIn.account.profile };

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return Response.json({ ok: false, code: "INVALID_INPUT" }, { status: 400 });
  }
  const text = (key: string) => (typeof body[key] === "string" ? (body[key] as string) : "");

  if (action === "start") {
    const result = await startPayment(caller, text("bookingId"));
    return Response.json(result);
  }
  if (action === "confirm") {
    const result = await confirmPayment(caller, { orderId: text("orderId"), paymentId: text("paymentId"), signature: text("signature") });
    if (result.changed) revalidatePath("/[locale]/dashboard", "layout");
    return Response.json(result.ok ? { ok: true } : { ok: false, code: result.code });
  }
  const result = await reportPaymentFailure(caller, { orderId: text("orderId"), paymentId: text("paymentId") });
  if (result.ok && result.changed) revalidatePath("/[locale]/dashboard", "layout");
  return Response.json(result.ok ? { ok: true } : result);
}
