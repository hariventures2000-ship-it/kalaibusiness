import "server-only";
import { takeRateLimit } from "./rate-limit";
import { createServiceClient } from "./supabase/server";

export type SecurityEvent = "sign_in" | "sign_out" | "sign_in_failed" | "access_denied" | "password_changed" | "password_reset";

/** Enough to recognise a mistyped address without keeping it: "ha***@example.com". */
export const maskEmail = (email: string) => email.replace(/^(.{0,2})[^@]*/, "$1***");

/**
 * Writes sign-ins and refused access to the audit trail. Never stops the request it describes, and
 * takes only a few entries an hour per person so nobody can flood the log.
 */
export async function recordSecurityEvent(action: SecurityEvent, options: { actor?: string; detail?: string; limit?: number } = {}): Promise<void> {
  const service = createServiceClient();
  if (!service) return;
  if (!(await takeRateLimit(`log-${action}`, options.limit ?? 30, 3600, options.actor))) return;
  const { error } = await service.rpc("log_security_event", { p_action: action, p_actor: options.actor ?? null, p_detail: options.detail ?? null });
  if (error) console.error("[security-log]", error.code ?? error.message);
}
