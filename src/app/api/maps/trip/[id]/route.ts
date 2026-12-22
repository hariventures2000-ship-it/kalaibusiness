import type { NextRequest } from "next/server";
import { z } from "zod";
import { getAccount } from "@/lib/auth";
import { fetchStaticMap, isMapsConfigured } from "@/lib/maps";
import { takeRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

interface Tracking {
  visible: boolean;
  polyline: string | null;
  pickup_point: [number, number] | null;
  drop_point: [number, number] | null;
  location: { lat: number; lng: number } | null;
}

/**
 * A map picture of one booking's route and, once the driver is on the way, the vehicle.
 * The database decides who may see it, so only the customer and travel staff get one.
 */
export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const account = await getAccount();
  if (!isMapsConfigured || !account || account.profile.status !== "active" || !z.uuid().safeParse(id).success) {
    return new Response(null, { status: 404 });
  }
  if (!(await takeRateLimit("map", 120, 600, account.profile.id))) return new Response(null, { status: 429 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("trip_tracking", { p_booking: id });
  if (error || !data) return new Response(null, { status: 404 });
  const trip = data as Tracking;
  const image = await fetchStaticMap({
    polyline: trip.polyline,
    pickup: trip.pickup_point,
    drop: trip.drop_point,
    vehicle: trip.visible && trip.location ? [Number(trip.location.lat), Number(trip.location.lng)] : null,
  }).catch(() => null);
  if (!image?.ok || !image.headers.get("content-type")?.startsWith("image/")) return new Response(null, { status: 502 });
  return new Response(image.body, {
    headers: { "Content-Type": image.headers.get("content-type")!, "Cache-Control": "private, max-age=10", "X-Content-Type-Options": "nosniff" },
  });
}
