import type { NextRequest } from "next/server";
import { getAccount } from "@/lib/auth";
import { normaliseEnquiry, validateEnquiry, type Enquiry, type EnquiryErrors } from "@/lib/enquiry";
import { isMailConfigured, sendEnquiryEmail } from "@/lib/mailer";
import { takeRateLimit } from "@/lib/rate-limit";
import { createServiceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 20_000;
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

/** Sends in progress or recently completed, so a retried request is never emailed twice. */
const submissions = new Map<string, Promise<void>>();

/** "code" and the field errors are keys in the "errors" dictionary. */
function reply(status: number, body: { ok: boolean; code?: string; errors?: EnquiryErrors }) {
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

/** Reads at most MAX_BODY_BYTES, whatever Content-Length claims. Returns null when it is larger. */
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

/** Stores the enquiry for the dashboards. Returns false when the database is not connected. */
async function saveEnquiry(enquiry: Enquiry, isQuotation: boolean, submissionId: string | null): Promise<boolean> {
  const service = createServiceClient();
  if (!service) return false;
  const account = await getAccount();
  const { business, ...details } = enquiry;
  const { error } = await service.from("customer_enquiries").insert({
    ...details,
    business_slug: business === "general" ? null : business,
    kind: isQuotation ? "quotation" : "enquiry",
    customer_id: account?.profile.status === "active" ? account.profile.id : null,
    submission_id: submissionId,
  });
  // 23505: the same submission was already stored, so a retry has nothing left to do.
  if (error && error.code !== "23505") throw new Error(error.message);
  return true;
}

/** Succeeds when at least one channel, the database or the inbox, has accepted the enquiry. */
async function deliver(enquiry: Enquiry, isQuotation: boolean, submissionId: string | null): Promise<void> {
  const results = await Promise.allSettled([
    saveEnquiry(enquiry, isQuotation, submissionId),
    isMailConfigured() ? sendEnquiryEmail(enquiry, isQuotation).then(() => true) : Promise.resolve(false),
  ]);
  for (const result of results) {
    // Log the cause only, never the customer's details.
    if (result.status === "rejected") console.error("[contact] Delivery problem:", (result.reason as Error)?.message ?? "unknown");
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

  // Hidden field that people never see; only automated form fillers complete it.
  if (body.website) return reply(400, { ok: false, code: "GENERIC" });

  const enquiry = normaliseEnquiry(body);
  const errors = validateEnquiry(enquiry);
  if (Object.keys(errors).length > 0) return reply(422, { ok: false, code: "CHECK_FIELDS", errors });

  if (!isMailConfigured() && !createServiceClient()) {
    console.error("[contact] Enquiry not sent: set the SMTP_* values or SUPABASE_SERVICE_ROLE_KEY. See .env.example.");
    return reply(503, { ok: false, code: "ENQUIRIES_OFF" });
  }

  const id = typeof body.submissionId === "string" && /^[\w-]{16,64}$/.test(body.submissionId) ? body.submissionId : null;
  let sending = id ? submissions.get(id) : undefined;

  if (!sending) {
    if (!(await takeRateLimit("enquiry", 5, 600))) return reply(429, { ok: false, code: "RATE_LIMITED" });

    sending = deliver(enquiry, body.kind === "quotation", id);
    if (id) {
      submissions.set(id, sending);
      const forget = () => void submissions.delete(id);
      // Forget failures at once so the customer can retry; remember successes for a while.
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
