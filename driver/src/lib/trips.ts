import "server-only";
import { createClient } from "./supabase/server";

/** One of the driver's own trips, as driver_trips() returns it. No fares, emails or other drivers' data. */
export interface Trip {
  id: string; reference: string; status: string; trip_type: string; pickup_location: string; drop_location: string;
  starts_at: string; ends_at: string | null; passenger_count: number; contact_name: string; contact_phone: string | null;
  requirements: string | null; vehicle_name: string; registration_number: string | null; stops: string[] | null; luggage_bags: number | null;
  payment_status: string; distance_km: number | null; duration_minutes: number | null;
  pickup_lat: number | null; pickup_lng: number | null; drop_lat: number | null; drop_lng: number | null; vehicle_model: string | null;
}

export const SHARING = ["driver_accepted", "driver_en_route", "driver_arrived", "trip_started"];
const UNDER_WAY = ["trip_started", "driver_arrived", "driver_en_route"];

/** The next step from each status, in the order the database allows. */
export const nextStep: Record<string, { status: string; label: string; confirm?: boolean }> = {
  driver_assigned: { status: "driver_accepted", label: "accept" },
  driver_accepted: { status: "driver_en_route", label: "enRoute" },
  driver_en_route: { status: "driver_arrived", label: "arrived" },
  driver_arrived: { status: "trip_started", label: "start" },
  trip_started: { status: "trip_completed", label: "complete", confirm: true },
};

/** The driver's trips. Empty for a driver who is not active: the database returns nothing then. */
export async function getTrips(): Promise<Trip[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("driver_trips");
  if (error) throw new Error(`Database: ${error.message}`);
  return (data ?? []) as Trip[];
}

export function sortTrips(trips: Trip[], now = Date.now()) {
  const byStart = [...trips].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const open = byStart.filter((trip) => trip.status !== "trip_completed");
  const awaiting = open.filter((trip) => trip.status === "driver_assigned");
  // A trip under way, or else the next accepted one that can already be started (12 hours before pickup).
  const active = open.find((trip) => UNDER_WAY.includes(trip.status))
    ?? open.find((trip) => trip.status === "driver_accepted" && Date.parse(trip.starts_at) - 12 * 3600_000 <= now) ?? null;
  const upcoming = open.filter((trip) => trip.status === "driver_accepted" && trip.id !== active?.id);
  const completed = trips.filter((trip) => trip.status === "trip_completed").sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  return { open, awaiting, active, upcoming, completed, next: open.find((trip) => trip.id !== active?.id) ?? null };
}

/** A Google Maps link that starts navigation, using exact coordinates when the route was measured. */
export function navigationLink(lat: number | null, lng: number | null, place: string) {
  const destination = lat != null && lng != null ? `${lat},${lng}` : place;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=driving`;
}
