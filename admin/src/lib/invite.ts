import "server-only";
import { randomBytes } from "node:crypto";
import { createServiceClient } from "./supabase/server";

const adminUrl = (process.env.NEXT_PUBLIC_ADMIN_URL || "http://localhost:3001").replace(/\/$/, "");
/** Drivers sign in to their own portal, never to this one. */
const driverPortalUrl = (process.env.NEXT_PUBLIC_DRIVER_URL || "http://localhost:3002").replace(/\/$/, "");

export const callbackUrl = (next: string, base = adminUrl) => `${base}/auth/callback?next=${encodeURIComponent(next)}`;

/**
 * For drivers only: nobody can be invited to this portal, which has a single owner.
 * Finds the account for this email, or creates one by emailing an invitation.
 * Grants nothing by itself: the caller then uses a database function that checks their own permission.
 */
export async function findOrInvite(
  email: string, name: string,
): Promise<{ userId: string; invited: boolean } | { code: string }> {
  const service = createServiceClient();
  if (!service) return { code: "INVITES_OFF" };
  const { data: existing } = await service.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing) {
    const { data: found, error } = await service.auth.admin.getUserById(existing.id);
    if (error || !found.user) return { code: "INVITE_FAILED" };
    if (found.user.email_confirmed_at) return { userId: existing.id, invited: false };
    // Nobody has proved they own this address yet, so a stranger may have registered it with a password they know.
    // Replace that password before the account is given any access, then invite the real owner.
    const { error: resetError } = await service.auth.admin.updateUserById(existing.id, { password: `${randomBytes(24).toString("base64url")}aA1!` });
    if (resetError) return { code: "INVITE_FAILED" };
    const { error: profileError } = await service.from("profiles").update({ full_name: name, phone: null }).eq("id", existing.id);
    if (profileError) return { code: "INVITE_FAILED" };
  }
  const { data, error } = await service.auth.admin.inviteUserByEmail(email, {
    redirectTo: callbackUrl("/set-password", driverPortalUrl),
    data: { full_name: name },
  });
  if (error || !data.user) {
    console.error("[invite]", error?.code ?? error?.message);
    return { code: error?.code === "over_email_send_rate_limit" ? "RATE_LIMITED" : "INVITE_FAILED" };
  }
  return { userId: data.user.id, invited: true };
}
