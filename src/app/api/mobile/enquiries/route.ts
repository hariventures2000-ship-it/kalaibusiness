import type { NextRequest } from "next/server";
import { normaliseEnquiry, validateEnquiry, type Enquiry } from "@/lib/enquiry";
import { isMailConfigured, isSmtpConfigured, sendEnquiryEmail } from "@/lib/mailer";
import { getMobileAccount } from "@/lib/mobile-auth";
import {
  buildConstructionSubject,
  formatConstructionMessage,
  normaliseConstructionEnquiry,
  validateConstructionEnquiry,
} from "@/lib/mnm/construction-enquiry";
import { company as construction } from "@/lib/mnm/content";
import { takeRateLimit } from "@/lib/rate-limit";
import { createServiceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/**
 * Enquiries and quotation requests from the signed-in mobile app (Authorization: Bearer ...).
 *
 * The website's /api/contact and /api/construction-enquiry accept only same-origin browser posts,
 * which an app cannot make. This route does the same work for a signed-in app user: the same
 * validation (src/lib/enquiry.ts, src/lib/mnm/construction-enquiry.ts), the same
 * `customer_enquiries` row (linked to the customer, so it shows in their app and on the website),
 * and the same emails. The owner sees it in the admin site and the owner app.
 *
 *   POST /api/mobile/enquiries  { form: "general", business, subject, message, kind?: "quotation", submissionId }
 *   POST /api/mobile/enquiries  { form: "construction", ...construction quotation fields, submissionId }
 */
export async function POST(request: NextRequest) {
  const signedIn = await getMobileAccount(request);
  if (!signedIn || signedIn.account.profile.status !== "active") return Response.json({ ok: false, code: "NOT_ALLOWED" }, { status: 401 });
  const { profile } = signedIn.account;

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ ok: false, code: "INVALID_INPUT" }, { status: 400 });
  }

  const isConstruction = body.form === "construction";
  let enquiry: Enquiry;
  let isQuotation: boolean;
  if (isConstruction) {
    const structured = normaliseConstructionEnquiry(body);
    const errors = validateConstructionEnquiry(structured);
    if (Object.keys(errors).length > 0) return Response.json({ ok: false, code: "CHECK_FIELDS", errors }, { status: 422 });
    enquiry = normaliseEnquiry({
      name: structured.name, email: structured.email, phone: structured.mobile, business: "kalai-construction",
      subject: buildConstructionSubject(structured), message: formatConstructionMessage(structured),
    });
    isQuotation = true;
  } else {
    // Name, email and phone default to the account's own details.
    enquiry = normaliseEnquiry({
      name: body.name || profile.full_name, email: body.email || profile.email || "", phone: body.phone || profile.phone || "",
      business: body.business, subject: body.subject, message: body.message,
    });
    isQuotation = body.kind === "quotation";
  }
  const errors = validateEnquiry(enquiry);
  if (Object.keys(errors).length > 0) return Response.json({ ok: false, code: "CHECK_FIELDS", errors }, { status: 422 });

  const service = createServiceClient();
  if (!service) return Response.json({ ok: false, code: "ENQUIRIES_OFF" }, { status: 503 });
  if (!(await takeRateLimit("enquiry", 5, 600, profile.id))) return Response.json({ ok: false, code: "RATE_LIMITED" }, { status: 429 });

  const submissionId = typeof body.submissionId === "string" && /^[\w-]{16,64}$/.test(body.submissionId) ? body.submissionId : null;
  const { business, ...details } = enquiry;
  const { error } = await service.from("customer_enquiries").insert({
    ...details,
    business_slug: business === "general" ? null : business,
    kind: isQuotation ? "quotation" : "enquiry",
    customer_id: profile.id,
    submission_id: submissionId,
  });
  // 23505: this submission was already saved, so a retry has nothing left to do (and sends no second email).
  if (error?.code === "23505") return Response.json({ ok: true });
  if (error) {
    console.error("[mobile-enquiry] Not saved:", error.message);
    return Response.json({ ok: false, code: "SEND_FAILED" }, { status: 502 });
  }

  // The enquiry is saved; email is best effort, as on the website.
  try {
    if (isConstruction && isSmtpConfigured()) {
      const inboxes = [process.env.CONSTRUCTION_QUOTE_EMAIL || construction.quotationEmail, process.env.CONTACT_TO_EMAIL]
        .filter((address): address is string => Boolean(address)).map((address) => address.trim().toLowerCase());
      await sendEnquiryEmail(enquiry, true, [...new Set(inboxes)]);
    } else if (!isConstruction && isMailConfigured()) {
      await sendEnquiryEmail(enquiry, isQuotation);
    }
  } catch (problem) {
    console.error("[mobile-enquiry] Email problem:", (problem as Error).message);
  }
  return Response.json({ ok: true });
}
