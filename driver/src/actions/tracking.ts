"use server";

import { z } from "zod";
import { checkDriver } from "@/lib/access";
import { databaseCode } from "@/lib/database-error";
import { takeRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

/** What the duty panel shows. Comes from driver_tracking_state() in the database. */
export interface TrackingState {
  enabled: boolean;
  can_work: boolean;
  interval: number;
  trip_interval: number;
  duty_interval: number;
  session: { id: string; started_at: string; device: string | null } | null;
  trip: { id: string; status: string; reference: string } | null;
  last: { at: string; received_at: string; accuracy: number | null } | null;
}

type Result<T = object> = ({ ok: true } & T) | { ok: false; code: string };

const device = z.string().regex(/^[A-Za-z0-9-]{16,64}$/);
const point = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  at: z.iso.datetime({ offset: true }),
  accuracy: z.number().min(0).max(100_000).nullable(),
  heading: z.number().min(0).max(360).nullable(),
  speed: z.number().min(0).max(400).nullable(),
  altitude: z.number().min(-1000).max(10_000).nullable(),
});

export async function getTrackingState(): Promise<Result<{ state: TrackingState }>> {
  if (!(await checkDriver(false))) return { ok: false, code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("driver_tracking_state");
  return error ? { ok: false, code: databaseCode(error) } : { ok: true, state: data as TrackingState };
}

/** Goes on duty from this phone, after the driver has agreed to be tracked while on duty. */
export async function startDuty(input: { device: string; platform: "web" | "android" | "ios"; name?: string; version?: string; consent: boolean }): Promise<Result<{ state: TrackingState }>> {
  const parsed = z.object({
    device, platform: z.enum(["web", "android", "ios"]), name: z.string().max(80).optional(), version: z.string().max(40).optional(), consent: z.literal(true),
  }).safeParse(input);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const account = await checkDriver();
  if (!account) return { ok: false, code: "NOT_ALLOWED" };
  if (!(await takeRateLimit("duty", 30, 3600, account.id))) return { ok: false, code: "RATE_LIMITED" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("driver_start_duty", {
    p_device: parsed.data.device, p_platform: parsed.data.platform, p_device_name: parsed.data.name ?? null, p_app_version: parsed.data.version ?? null,
  });
  return error ? { ok: false, code: databaseCode(error) } : { ok: true, state: data as TrackingState };
}

/** Goes off duty: tracking stops. Refused while a trip is under way. */
export async function endDuty(): Promise<Result<{ state: TrackingState }>> {
  if (!(await checkDriver(false))) return { ok: false, code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("driver_end_duty");
  return error ? { ok: false, code: databaseCode(error) } : { ok: true, state: data as TrackingState };
}

/**
 * Real readings from this phone, queued while offline and sent in batches. The database checks
 * the device, the duty session and every reading, and says how often to send next.
 */
export async function reportLocations(input: { device: string; points: z.input<typeof point>[] }): Promise<Result<{ accepted: number; skipped: number; interval: number; trip: string | null }>> {
  const parsed = z.object({ device, points: z.array(point).min(1).max(60) }).safeParse(input);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const account = await checkDriver();
  if (!account) return { ok: false, code: "NOT_ALLOWED" };
  // About one batch every five seconds at most, with room for catching up after a lost connection.
  if (!(await takeRateLimit("location", 1500, 3600, account.id))) return { ok: false, code: "RATE_LIMITED" };
  const points = parsed.data.points.map((p) => ({ ...p, heading: p.heading === 360 ? 0 : p.heading }));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("driver_report_locations", { p_device: parsed.data.device, p_points: points });
  if (error) return { ok: false, code: databaseCode(error) };
  const result = data as { accepted: number; skipped: number; interval: number; trip: string | null };
  return { ok: true, ...result };
}
