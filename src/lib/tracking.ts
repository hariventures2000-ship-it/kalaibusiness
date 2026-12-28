/** What the customer's tracking page receives from trip_tracking(). */
export interface TripTracking {
  status: string;
  visible: boolean;
  /** From when the customer may follow the driver (the configured time before pickup). */
  visible_from: string;
  /** The owner let this customer follow the driver earlier than usual. */
  override: boolean;
  ended: boolean;
  starts_at: string;
  pickup: string;
  drop: string;
  thresholds: { fresh: number; stale: number };
  /** Only a recent reading made for this trip; never an old position presented as live. */
  location: { lat: number; lng: number; accuracy: number | null; heading: number | null; speed: number | null; at: string; age: number } | null;
  /** Straight-line distance, not a road distance or arrival time. */
  distance_to_pickup_m: number | null;
}

/** Only the fields the page uses, so nothing else the database adds reaches the browser by accident. */
export const pickTracking = ({ status, visible, visible_from, override, ended, starts_at, pickup, drop, thresholds, location, distance_to_pickup_m }: TripTracking): TripTracking =>
  ({ status, visible, visible_from, override, ended, starts_at, pickup, drop, thresholds, location, distance_to_pickup_m });
