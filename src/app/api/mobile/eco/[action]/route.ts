import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import { confirmEcoPayment, placeEcoOrder, reportEcoPaymentFailure, startEcoPayment } from "@/lib/eco-payments";
import { getMobileAccount } from "@/lib/mobile-auth";

export const runtime = "nodejs";

/**
 * Kalai Eco Plates checkout for the mobile app, signed in with a Supabase access token
 * (Authorization: Bearer ...). The same steps as the website's store actions:
 *
 *   POST /api/mobile/eco/place          { request, addressId, method, coupon?, notes? } -> { ok, number, orderId, status }
 *   POST /api/mobile/eco/pay-start      { orderId }                                    -> { ok, checkout }
 *   POST /api/mobile/eco/pay-confirm    { orderId, paymentId, signature }              -> { ok, number }
 *   POST /api/mobile/eco/pay-failed     { orderId, paymentId }                         -> { ok }
 *
 * Cart, addresses, order history and cancelling use the database directly, as the website does.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  if (!["place", "pay-start", "pay-confirm", "pay-failed"].includes(action)) return Response.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });

  const signedIn = await getMobileAccount(request);
  if (!signedIn || signedIn.account.profile.status !== "active") return Response.json({ ok: false, code: "NOT_ALLOWED" }, { status: 401 });
  const caller = { supabase: signedIn.supabase, profile: signedIn.account.profile };
  const locale = signedIn.account.profile.preferred_language === "ta" ? "ta" : "en";

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return Response.json({ ok: false, code: "INVALID_INPUT" }, { status: 400 });
  }
  const text = (key: string) => (typeof body[key] === "string" ? (body[key] as string) : "");

  if (action === "place") {
    const result = await placeEcoOrder(
      caller,
      { request: text("request"), addressId: text("addressId"), method: text("method"), coupon: body.coupon, notes: body.notes },
      locale,
    );
    if (result.ok) revalidatePath("/[locale]/dashboard", "layout");
    return Response.json(result);
  }
  if (action === "pay-start") return Response.json(await startEcoPayment(caller, text("orderId")));
  if (action === "pay-confirm") {
    const result = await confirmEcoPayment(caller, { orderId: text("orderId"), paymentId: text("paymentId"), signature: text("signature") }, locale);
    if (!result.ok) return Response.json(result);
    if (result.changed) revalidatePath("/[locale]/dashboard", "layout");
    return Response.json({ ok: true, number: result.number });
  }
  return Response.json(await reportEcoPaymentFailure(caller, { orderId: text("orderId"), paymentId: text("paymentId") }));
}
