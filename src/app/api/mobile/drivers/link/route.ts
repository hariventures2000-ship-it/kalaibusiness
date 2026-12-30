import { randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { getMobileAccount } from "@/lib/mobile-auth";
import { takeRateLimit } from "@/lib/rate-limit";
import { createServiceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.kalaibusiness.com").replace(/\/$/, "");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The owner app's "Link app account" for a driver: the same steps as the admin site's
 * `inviteDriver` + `findOrInvite` (admin/src/actions/drivers.ts, admin/src/lib/invite.ts).
 *
 * - Only the owner (SUPER_ADMIN, read from `user_roles` on the server) may call it.
 * - An existing account with a confirmed email is linked at once. That is how someone who
 *   already registered in the app (or with Google) becomes a driver.
 * - An unconfirmed account has its password replaced first, so a stranger who registered the
 *   driver's email cannot keep access; then, as for a new email, an invitation is emailed.
 * - The role change itself is done by the database function `link_driver_account`, called as the
 *   owner, which checks the owner's permission and that the account is a plain customer account.
 *
 *   POST /api/mobile/drivers/link  { driverId }
 */
export async function POST(request: NextRequest) {
  const signedIn = await getMobileAccount(request);
  if (!signedIn || signedIn.account.role !== "SUPER_ADMIN" || signedIn.account.profile.status !== "active") {
    return Response.json({ ok: false, code: "NOT_ALLOWED" }, { status: 403 });
  }
  const { supabase, account } = signedIn;

  let driverId: unknown;
  try {
    driverId = ((await request.json()) as { driverId?: unknown })?.driverId;
  } catch {
    driverId = null;
  }
  if (typeof driverId !== "string" || !UUID.test(driverId)) return Response.json({ ok: false, code: "INVALID_INPUT" }, { status: 400 });

  const { data: record } = await supabase.from("drivers").select("full_name, email, user_id").eq("id", driverId).maybeSingle();
  if (!record) return Response.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  if (record.user_id) return Response.json({ ok: false, code: "ACCOUNT_IN_USE" }, { status: 409 });
  if (!record.email) return Response.json({ ok: false, code: "EMAIL_NEEDED" }, { status: 400 });
  if (!(await takeRateLimit("invite", 20, 3600, account.profile.id))) return Response.json({ ok: false, code: "RATE_LIMITED" }, { status: 429 });

  const service = createServiceClient();
  if (!service) return Response.json({ ok: false, code: "INVITES_OFF" }, { status: 503 });
  const email = String(record.email).trim().toLowerCase();

  let userId: string | null = null;
  let invited = false;
  const { data: existing } = await service.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing) {
    const { data: found, error } = await service.auth.admin.getUserById(existing.id);
    if (error || !found.user) return Response.json({ ok: false, code: "INVITE_FAILED" }, { status: 502 });
    if (found.user.email_confirmed_at) {
      userId = existing.id;
    } else {
      const { error: resetError } = await service.auth.admin.updateUserById(existing.id, { password: `${randomBytes(24).toString("base64url")}aA1!` });
      if (resetError) return Response.json({ ok: false, code: "INVITE_FAILED" }, { status: 502 });
      const { error: profileError } = await service.from("profiles").update({ full_name: record.full_name, phone: null }).eq("id", existing.id);
      if (profileError) return Response.json({ ok: false, code: "INVITE_FAILED" }, { status: 502 });
    }
  }
  if (!userId) {
    // The invitation opens the website's own "set a new password" page; then the driver signs in to the app.
    const { data, error } = await service.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${siteUrl}/auth/callback?locale=en&next=${encodeURIComponent("/reset-password")}`,
      data: { full_name: record.full_name },
    });
    if (error || !data.user) {
      console.error("[mobile driver invite]", error?.code ?? error?.message);
      return Response.json({ ok: false, code: error?.code === "over_email_send_rate_limit" ? "RATE_LIMITED" : "INVITE_FAILED" }, { status: 502 });
    }
    userId = data.user.id;
    invited = true;
  }

  const { error } = await supabase.rpc("link_driver_account", { p_driver: driverId, p_user: userId });
  if (error) {
    const code = /ACCOUNT_IN_USE|NOT_ALLOWED/.exec(error.message)?.[0] ?? "LINK_FAILED";
    return Response.json({ ok: false, code }, { status: 409 });
  }
  return Response.json({ ok: true, invited });
}
