import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function authorised(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16 || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Once a day, Vercel Cron calls this with the CRON_SECRET it was given. Customers and drivers
 * get an in-app reminder for trips starting within 24 hours; each booking is reminded once.
 */
export async function GET(request: NextRequest) {
  if (!authorised(request.headers.get("authorization"))) return reply(401, { result: "unauthorised" });
  const service = createServiceClient();
  if (!service) return reply(503, { result: "not_configured" });
  const { data, error } = await service.rpc("send_trip_reminders");
  if (error) {
    console.error("[cron] reminders:", error.code);
    return reply(500, { result: "failed" });
  }
  // Unpaid Eco Plates orders past their payment window give their stock back.
  const released = await service.rpc("eco_release_expired_orders");
  if (released.error) console.error("[cron] eco release:", released.error.code);
  // Route history older than the retention period is deleted, and abandoned duty sessions are closed.
  const upkeep = await service.rpc("tracking_upkeep");
  if (upkeep.error) console.error("[cron] tracking upkeep:", upkeep.error.code);
  return reply(200, { result: "ok", reminded: data, released: released.data ?? 0, tracking: upkeep.data ?? null });
}
