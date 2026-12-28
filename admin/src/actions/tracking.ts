"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkOwner } from "@/lib/access";
import { databaseCode } from "@/lib/database-error";
import { failed, field, parseForm, type FormState } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

export interface LiveLocation { lat: number; lng: number; accuracy: number | null; heading: number | null; speed: number | null; at: string; received_at: string; age: number; source: string; this_shift: boolean }
export interface LiveTrip {
  id: string; reference: string; status: string; starts_at: string; pickup: string; drop: string; contact: string | null;
  pickup_point: [number, number] | null; drop_point: [number, number] | null; polyline: string | null; override: boolean;
}
export interface LiveDriver {
  id: string; name: string; phone: string; code: string | null; photo: string | null;
  state: "on_trip" | "assigned" | "available" | "offline"; freshness: "fresh" | "delayed" | "stale" | "lost" | "none";
  on_duty: boolean; duty_since: string | null; platform: string | null; device_seen_at: string | null; awaiting_accept: number;
  vehicle: { id: string; name: string; registration: string | null; category: string; category_id: string; source: string } | null;
  trip: LiveTrip | null;
  location: LiveLocation | null;
}
export interface LiveAlert { kind: string; level: string; driver?: string; name?: string; booking?: string; reference?: string; at?: string; minutes?: number; metres?: number; starts_at?: string }
export interface LiveSnapshot {
  now: string;
  settings: { enabled: boolean; fresh: number; stale: number; offline: number; trip_interval: number; duty_interval: number };
  summary: { approved: number; on_duty: number; on_trip: number; available: number; offline: number; stale: number; active_bookings: number; completed_today: number };
  drivers: LiveDriver[];
  alerts: LiveAlert[];
}

type Result<T> = ({ ok: true } & T) | { ok: false; code: string };

/**
 * Everything the live map shows, in one call. The page asks again every few seconds. Photos are
 * private files: their ten-minute links are made only when asked for, not on every refresh.
 */
export async function liveSnapshot(withPhotos = false): Promise<Result<{ snapshot: LiveSnapshot; photos: Record<string, string> | null }>> {
  if (!(await checkOwner())) return { ok: false, code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tracking_overview");
  if (error) return { ok: false, code: databaseCode(error) };
  const snapshot = data as LiveSnapshot;
  let photos: Record<string, string> | null = null;
  if (withPhotos) {
    const paths = snapshot.drivers.map((driver) => driver.photo).filter((path): path is string => Boolean(path));
    const signed = paths.length ? await supabase.storage.from("driver-documents").createSignedUrls(paths, 600) : { data: [] };
    photos = Object.fromEntries((signed.data ?? []).flatMap((item) => (item.signedUrl && item.path ? [[item.path, item.signedUrl]] : [])));
  }
  return { ok: true, snapshot, photos };
}

/** The route a driver actually took: for one trip, or since a time. The database records that it was looked at. */
export async function driverTrail(input: { driver: string; booking?: string | null; hours?: number }): Promise<Result<{ points: [number, number, string, number | null, string][] }>> {
  const parsed = z.object({ driver: z.uuid(), booking: z.uuid().nullish(), hours: z.number().int().min(1).max(24 * 30).optional() }).safeParse(input);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  if (!(await checkOwner())) return { ok: false, code: "NOT_ALLOWED" };
  const { driver, booking, hours } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tracking_driver_trail", {
    p_driver: driver, p_booking: booking ?? null, p_from: booking ? null : new Date(Date.now() - (hours ?? 12) * 3.6e6).toISOString(), p_to: null,
  });
  return error ? { ok: false, code: databaseCode(error) } : { ok: true, points: data as [number, number, string, number | null, string][] };
}

/** Lets the customer follow the driver before the usual window, or takes that back. */
export async function setTrackingOverride(booking: string, on: boolean): Promise<Result<object>> {
  if (!z.uuid().safeParse(booking).success) return { ok: false, code: "INVALID_INPUT" };
  if (!(await checkOwner())) return { ok: false, code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_tracking_override", { p_booking: booking, p_on: on });
  return error ? { ok: false, code: databaseCode(error) } : { ok: true };
}

const settings = z.object({
  tracking_enabled: field.checkbox,
  active_trip_interval_seconds: field.whole(5, 60),
  duty_interval_seconds: field.whole(15, 300),
  min_move_metres: field.whole(0, 500),
  customer_visibility_minutes: field.whole(0, 240),
  fresh_seconds: field.whole(15, 600),
  stale_seconds: field.whole(60, 3600),
  offline_seconds: field.whole(120, 86400),
  accept_alert_minutes: field.whole(5, 1440),
  arrival_radius_metres: field.whole(50, 5000),
  retention_days: field.whole(7, 730),
});

/** How often phones report, what counts as live or stale, what customers see, and how long history is kept. */
export async function saveTrackingSettings(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(settings, form);
  if (state) return state;
  if (!(data.fresh_seconds < data.stale_seconds && data.stale_seconds < data.offline_seconds)) {
    return { ...failed(form, "CHECK_FIELDS"), errors: { stale_seconds: "THRESHOLD_ORDER" } };
  }
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("tracking_settings").update(data).eq("id", true);
  if (error) return failed(form, databaseCode(error));
  revalidatePath("/live", "layout");
  return { ok: true };
}
