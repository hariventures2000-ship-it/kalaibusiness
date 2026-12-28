import type { NextRequest } from "next/server";
import { getAccount } from "@/lib/auth";
import { normaliseEnquiry, validateEnquiry, type Enquiry, type EnquiryErrors } from "@/lib/enquiry";
import { isSmtpConfigured, sendEnquiryEmail } from "@/lib/mailer";
import {
  buildConstructionSubject,
  formatConstructionMessage,
  normaliseConstructionEnquiry,
  validateConstructionEnquiry,
  type ConstructionEnquiryErrors,
} from "@/lib/mnm/construction-enquiry";
import { company } from "@/lib/mnm/content";
import { takeRateLimit } from "@/lib/rate-limit";
import { createServiceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 20_000;
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

const submissions = new Map<string, Promise<void>>();

/** Quotation requests go to the support inbox, and to the company inbox too when it is a different one. */
function inboxes(): string[] {
  const all = [process.env.CONSTRUCTION_QUOTE_EMAIL || company.quotationEmail, process.env.CONTACT_TO_EMAIL];
  return [...new Set(all.filter((address): address is string => Boolean(address)).map((address) => address.trim().toLowerCase()))];
}

function reply(
  status: number,
  body: { ok: boolean; code?: string; errors?: EnquiryErrors | ConstructionEnquiryErrors },
) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function readLimitedBody(request: NextRequest): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function saveEnquiry(enquiry: Enquiry, submissionId: string | null): Promise<boolean> {
  const service = createServiceClient();
  if (!service) return false;
  const account = await getAccount();
  const { business, ...details } = enquiry;
  const { error } = await service.from("customer_enquiries").insert({
    ...details,
    business_slug: business,
    kind: "enquiry",
    customer_id: account?.profile.status === "active" ? account.profile.id : null,
    submission_id: submissionId,
  });
  if (error && error.code !== "23505") throw new Error(error.message);
  return true;
}

async function deliver(enquiry: Enquiry, submissionId: string | null): Promise<void> {
  const results = await Promise.allSettled([
    saveEnquiry(enquiry, submissionId),
    isSmtpConfigured() ? sendEnquiryEmail(enquiry, true, inboxes()).then(() => true) : Promise.resolve(false),
  ]);
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("[construction-enquiry] Delivery problem:", (result.reason as Error)?.message ?? "unknown");
    }
  }
  if (!results.some((result) => result.status === "fulfilled" && result.value)) throw new Error("not delivered");
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return reply(403, { ok: false, code: "NOT_ALLOWED" });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply(415, { ok: false, code: "GENERIC" });

  const raw = await readLimitedBody(request);
  if (raw === null) return reply(413, { ok: false, code: "TOO_LONG" });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return reply(400, { ok: false, code: "GENERIC" });
  }

  if (body.website) return reply(400, { ok: false, code: "GENERIC" });

  const structured = normaliseConstructionEnquiry(body);
  const structuredErrors = validateConstructionEnquiry(structured);
  if (Object.keys(structuredErrors).length > 0) {
    return reply(422, { ok: false, code: "CHECK_FIELDS", errors: structuredErrors });
  }

  const enquiry = normaliseEnquiry({
    name: structured.name,
    email: structured.email,
    phone: structured.mobile,
    business: "kalai-construction",
    subject: buildConstructionSubject(structured),
    message: formatConstructionMessage(structured),
  });
  const baseErrors = validateEnquiry(enquiry);
  if (Object.keys(baseErrors).length > 0) {
    return reply(422, { ok: false, code: "CHECK_FIELDS", errors: baseErrors });
  }

  if (!isSmtpConfigured() && !createServiceClient()) {
    console.error("[construction-enquiry] Enquiry not sent: set SMTP_* or SUPABASE_SERVICE_ROLE_KEY.");
    return reply(503, { ok: false, code: "ENQUIRIES_OFF" });
  }

  const id = typeof body.submissionId === "string" && /^[\w-]{16,64}$/.test(body.submissionId) ? body.submissionId : null;
  let sending = id ? submissions.get(id) : undefined;

  if (!sending) {
    if (!(await takeRateLimit("enquiry", 5, 600))) return reply(429, { ok: false, code: "RATE_LIMITED" });

    sending = deliver(enquiry, id);
    if (id) {
      submissions.set(id, sending);
      const forget = () => void submissions.delete(id);
      sending.then(() => void setTimeout(forget, DUPLICATE_WINDOW_MS).unref(), forget);
    }
  }

  try {
    await sending;
    return reply(200, { ok: true });
  } catch {
    return reply(502, { ok: false, code: "SEND_FAILED" });
  }
}
