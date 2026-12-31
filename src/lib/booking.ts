/** Booking shapes shared by the server and the browser. Rules live in the database. */

/** Booking references: KLT-2026-000001 now, KT-261218-1A2B3C for bookings made before. */
export const isBookingReference = (value: string) => /^(KLT-\d{4}-\d{6}|KT-\d{6}-[0-9A-F]{6})$/.test(value);

export const tripTypes = ["one_way", "round_trip", "local_rental", "outstation", "multi_day", "airport"] as const;
export type TripType = (typeof tripTypes)[number];

/**
 * How many times the pickup-to-drop distance is charged. Every trip starts at the pickup, reaches the
 * drop and the vehicle comes back to the pickup, so every trip type counts the distance twice:
 * - One way and airport: the customer's trip, plus the driver's drive back with the empty vehicle.
 * - Two-way, local rental, outstation and multi-day: the customer goes there and comes back.
 * The Kalai Business app uses the same rule (kalai_core TripType.chargedLegs).
 */
export const chargedLegs: Record<TripType, number> = { one_way: 2, round_trip: 2, local_rental: 2, outstation: 2, multi_day: 2, airport: 2 };
export const chargedKm = (tripType: TripType, km: number | null) => (km == null ? null : km * (chargedLegs[tripType] ?? 1));
/** Trips where only the driver comes back; on the others the customer comes back too. */
export const driverReturnsAlone = (tripType: TripType) => tripType === "one_way" || tripType === "airport";
/** Which explanation goes with the charged distance, if any. */
export const distanceBasis = (tripType: TripType): "driverReturn" | "thereAndBack" | null =>
  chargedLegs[tripType] === 2 ? (driverReturnsAlone(tripType) ? "driverReturn" : "thereAndBack") : null;
/**
 * Bookings made from this moment use the rule above. One-way, two-way and outstation trips changed
 * first; airport, local rental and multi-day trips were charged once until the second date.
 */
const chargedLegsFrom: Partial<Record<TripType, string>> = { airport: "2026-12-31T05:00:00Z", local_rental: "2026-12-31T05:00:00Z", multi_day: "2026-12-31T05:00:00Z" };
export const chargedLegsSince = (tripType: TripType) => chargedLegsFrom[tripType] ?? "2026-12-30T18:00:00Z";

export const vehicleGroups = ["car", "tempo_traveller", "minivan", "bus"] as const;
export type VehicleGroup = (typeof vehicleGroups)[number];

export const bookingStatuses = [
  "awaiting_payment", "payment_failed", "pending", "confirmed", "vehicle_assigned", "driver_assigned",
  "driver_accepted", "driver_en_route", "driver_arrived", "trip_started", "trip_completed",
  "cancellation_requested", "cancelled", "rejected",
] as const;
export type BookingStatus = (typeof bookingStatuses)[number];

export type PaymentStatus = "pending" | "partially_paid" | "paid" | "refund_pending" | "partially_refunded" | "refunded";

/** How the customer's bookings are grouped on their pages. */
export const bookingGroups = {
  upcoming: ["awaiting_payment", "payment_failed", "pending", "confirmed", "vehicle_assigned", "driver_assigned", "driver_accepted", "cancellation_requested"],
  active: ["driver_en_route", "driver_arrived", "trip_started"],
  completed: ["trip_completed"],
  cancelled: ["cancelled", "rejected"],
} as const satisfies Record<string, readonly BookingStatus[]>;
export type BookingGroup = keyof typeof bookingGroups;
export const groupOf = (status: BookingStatus): BookingGroup =>
  (Object.keys(bookingGroups) as BookingGroup[]).find((group) => (bookingGroups[group] as readonly string[]).includes(status)) ?? "upcoming";

/** The vehicle can be followed on a map in these states. */
export const isTrackable = (status: BookingStatus) => (bookingGroups.active as readonly string[]).includes(status);

export type PaymentMethod = "pay_later" | "cash" | "online";

export interface Vehicle {
  id: string;
  name: string;
  group: VehicleGroup;
  category: string;
  seats: number;
  bags: number | null;
  hasAc: boolean;
  features: string[];
  description: string | null;
  /** Full address of the first photo. */
  image: string | null;
  pricingModel: "per_km" | "hourly" | "full_day" | null;
  rate: number | null;
}

export interface FareLine {
  code: string;
  amount: number;
  quantity?: number;
  rate?: number;
  label?: string;
}

export interface Fare {
  status: "estimated" | "manual";
  lines: FareLine[];
  total: number | null;
  subtotal?: number;
  tax?: number;
  days: number;
  hours: number;
  ends_at?: string;
  toll_at_actual?: boolean;
  parking_at_actual?: boolean;
  waiting_rate?: number | null;
}

/** Exactly what the booking form collects. Dates are typed in India time, as "2026-12-31T09:30". */
export interface TripDetails {
  vehicleId: string;
  tripType: TripType;
  pickup: string;
  drop: string;
  /** Set when the address was chosen from the map suggestions. Lets the server measure the route. */
  pickupPlaceId: string;
  dropPlaceId: string;
  stops: { text: string; placeId: string }[];
  luggage: string;
  start: string;
  end: string;
  distance: string;
  passengers: string;
  name: string;
  phone: string;
  email: string;
  requirements: string;
  payment: PaymentMethod;
}

export interface Booking {
  id: string;
  reference: string;
  vehicle_name: string;
  trip_type: TripType;
  pickup_location: string;
  drop_location: string;
  starts_at: string;
  ends_at: string;
  distance_km: number | null;
  passenger_count: number;
  contact_name: string;
  contact_phone: string;
  contact_email: string;
  requirements: string | null;
  status: BookingStatus;
  status_note: string | null;
  estimate: Fare;
  estimated_total: number | null;
  final_fare: number | null;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  luggage_bags: number | null;
  stops: string[];
  route_source: "customer" | "maps";
  duration_minutes: number | null;
  cancellation_fee: number | null;
  created_at: string;
}

/** A measured route, as the server reports it back to the booking form. */
export interface RouteSummary {
  distanceKm: number;
  durationMinutes: number;
  /** For the map preview. */
  polyline: string;
  pickup: [number, number];
  drop: [number, number];
}

const LOCAL_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** Reads a date typed in India time. Returns null when it is not a real date. */
export function fromIndiaTime(value: string): Date | null {
  if (!LOCAL_TIME.test(value)) return null;
  const date = new Date(`${value}:00+05:30`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** The value a date field needs to show this moment in India time. */
export const toIndiaTime = (date: Date) => new Date(date.getTime() + 5.5 * 3600_000).toISOString().slice(0, 16);

/** Whether the customer can cancel, or ask to cancel, in this state. The database decides the details. */
export const isCancellable = (status: BookingStatus) =>
  ["awaiting_payment", "payment_failed", "pending", "confirmed", "vehicle_assigned", "driver_assigned", "driver_accepted", "driver_en_route", "driver_arrived"].includes(status);
