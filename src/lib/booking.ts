/** Booking shapes shared by the server and the browser. Rules live in the database. */

export const tripTypes = ["one_way", "round_trip", "local_rental", "outstation", "multi_day"] as const;
export type TripType = (typeof tripTypes)[number];

export const vehicleGroups = ["car", "tempo_traveller", "minivan", "bus"] as const;
export type VehicleGroup = (typeof vehicleGroups)[number];

export type BookingStatus =
  | "pending" | "confirmed" | "vehicle_assigned" | "driver_assigned"
  | "trip_started" | "trip_completed" | "cancelled" | "rejected";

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
  payment_status: "pending" | "partially_paid" | "paid";
  created_at: string;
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

/** Which of these statuses a customer may still try to cancel. */
export const isCancellable = (status: BookingStatus) =>
  ["pending", "confirmed", "vehicle_assigned", "driver_assigned"].includes(status);
