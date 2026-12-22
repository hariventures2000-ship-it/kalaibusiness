"use server";

import { z } from "zod";
import { getAccount } from "@/lib/auth";
import { databaseCode } from "@/lib/database-error";
import { takeRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export interface TripTracking {
  status: string;
  visible: boolean;
  starts_at: string;
  pickup: string;
  drop: string;
  location: { lat: number; lng: number; accuracy: number | null; heading: number | null; speed: number | null; at: string } | null;
}

/** The latest position the driver's phone reported. The database decides who may see it. */
export async function getTripTracking(bookingId: string): Promise<{ ok: true; trip: TripTracking } | { ok: false; code: string }> {
  const account = await getAccount();
  if (!account || account.profile.status !== "active") return { ok: false, code: "NOT_ALLOWED" };
  if (!z.uuid().safeParse(bookingId).success) return { ok: false, code: "NOT_FOUND" };
  if (!(await takeRateLimit("tracking", 240, 600, account.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("trip_tracking", { p_booking: bookingId });
  if (error) return { ok: false, code: databaseCode(error) };
  const { status, visible, starts_at, pickup, drop, location } = data as TripTracking;
  return { ok: true, trip: { status, visible, starts_at, pickup, drop, location } };
}
