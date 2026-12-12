import type { NextRequest } from "next/server";
import { normaliseEnquiry, validateEnquiry, type EnquiryErrors } from "@/lib/enquiry";
import { isMailConfigured, sendEnquiryEmail } from "@/lib/mailer";
import { isRateLimited } from "@/lib/rate-limit";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 20_000;
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

/** Sends in progress or recently completed, so a retried request is never emailed twice. */
const submissions = new Map<string, Promise<void>>();

function reply(status: number, body: { ok: boolean; message?: string; errors?: EnquiryErrors }) {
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

function clientAddress(request: NextRequest): string {
  // The right-most entry is the one added by the closest proxy; earlier ones can be forged.
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return forwarded || "unknown";
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return reply(403, { ok: false, message: "This request was not allowed." });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return reply(415, { ok: false, message: "Please use the enquiry form on our website." });

  const raw = await readLimitedBody(request);
  if (raw === null) return reply(413, { ok: false, message: "Your message is too long." });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return reply(400, { ok: false, message: "We couldn't read that enquiry. Please try again." });
  }

  // Hidden field that people never see; only automated form fillers complete it.
  if (body.website) return reply(400, { ok: false, message: "We couldn't accept that enquiry." });

  const enquiry = normaliseEnquiry(body);
  const errors = validateEnquiry(enquiry);
  if (Object.keys(errors).length > 0)
    return reply(422, { ok: false, message: "Please check the highlighted fields.", errors });

  if (!isMailConfigured()) {
    console.error("[contact] Enquiry not sent: SMTP_* and CONTACT_TO_EMAIL are not set. See .env.example.");
    return reply(503, {
      ok: false,
      message: "Online enquiries aren't available right now, so your message was not sent. Please contact us directly.",
    });
  }

  const id = typeof body.submissionId === "string" && /^[\w-]{16,64}$/.test(body.submissionId) ? body.submissionId : null;
  let sending = id ? submissions.get(id) : undefined;

  if (!sending) {
    if (isRateLimited(clientAddress(request)))
      return reply(429, { ok: false, message: "You've sent several enquiries already. Please wait a few minutes and try again." });

    sending = sendEnquiryEmail(enquiry);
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
  } catch (error) {
    // Log the cause only, never the customer's details.
    console.error("[contact] Mail server error:", error instanceof Error ? error.message : "unknown");
    return reply(502, { ok: false, message: "Your message could not be sent. Please try again in a moment." });
  }
}
