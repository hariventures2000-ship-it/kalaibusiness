/**
 * Google Maps Platform, called only from the server, so the key never reaches the browser.
 * Uses Places API (New) for address suggestions, Routes API for road distance and time,
 * and Maps Static API for map pictures, which the website passes on from its own address.
 *
 * In Google Cloud, restrict this key to those three APIs and set a daily quota.
 */

import { chargedLegs } from "./booking";

const key = process.env.GOOGLE_MAPS_API_KEY?.trim() ?? "";
// For automated tests against a stand-in. Leave unset everywhere else.
const testOrigin = process.env.GOOGLE_MAPS_TEST_ORIGIN?.replace(/\/$/, "");
const urls = {
  autocomplete: testOrigin ? `${testOrigin}/places:autocomplete` : "https://places.googleapis.com/v1/places:autocomplete",
  routes: testOrigin ? `${testOrigin}/routes` : "https://routes.googleapis.com/directions/v2:computeRoutes",
  staticMap: testOrigin ? `${testOrigin}/staticmap` : "https://maps.googleapis.com/maps/api/staticmap",
};

export const isMapsConfigured = key.length > 20;

export interface PlaceSuggestion {
  placeId: string;
  main: string;
  secondary: string;
}

export interface MeasuredRoute {
  /** Along the roads, for the whole journey (both ways for return trips). */
  distanceKm: number;
  durationMinutes: number;
  polyline: string;
  pickup: [number, number];
  drop: [number, number];
}

export class MapsError extends Error {}

/** Trips whose length is known from the map. Hire by the hour or day depends on the customer's plans. */
// Charged distance (see chargedLegs): one way pays the driver's return, two-way trip and outstation are there and back.
const legs: Partial<Record<string, number>> = { airport: 1, ...chargedLegs };
// Time on the road for the customer: a one-way customer travels one way, whoever drives back.
const travelLegs: Partial<Record<string, number>> = { round_trip: 2, outstation: 2 };
export const isMeasuredTrip = (tripType: string) => Boolean(legs[tripType]);

const PLACE_ID = /^[\w-]{10,300}$/;
export const isPlaceId = (value: unknown): value is string => typeof value === "string" && PLACE_ID.test(value);

export async function suggestPlaces(input: string, sessionToken: string, language: string): Promise<PlaceSuggestion[]> {
  if (!isMapsConfigured) return [];
  const response = await fetch(urls.autocomplete, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
    body: JSON.stringify({ input, sessionToken, languageCode: language, includedRegionCodes: ["in"] }),
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new MapsError(`Places ${response.status}`);
  const data = (await response.json()) as {
    suggestions?: { placePrediction?: { placeId: string; text?: { text: string }; structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } } } }[];
  };
  return (data.suggestions ?? []).flatMap(({ placePrediction: p }) =>
    p && isPlaceId(p.placeId)
      ? [{ placeId: p.placeId, main: p.structuredFormat?.mainText?.text ?? p.text?.text ?? "", secondary: p.structuredFormat?.secondaryText?.text ?? "" }]
      : [],
  ).slice(0, 6);
}

/** Measures the drive between two places along real roads, through up to five stops. */
const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

export async function measureRoute(tripType: string, pickupId: string, dropId: string, stopIds: string[], language: string): Promise<MeasuredRoute> {
  if (!isMapsConfigured) throw new MapsError("Not configured");
  const response = await fetch(urls.routes, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.legs.startLocation,routes.legs.endLocation",
    },
    body: JSON.stringify({
      origin: { placeId: pickupId },
      destination: { placeId: dropId },
      intermediates: stopIds.map((placeId) => ({ placeId })),
      travelMode: "DRIVE",
      routingPreference: "TRAFFIC_UNAWARE",
      languageCode: language,
      units: "METRIC",
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new MapsError(`Routes ${response.status}`);
  const data = (await response.json()) as {
    routes?: { distanceMeters?: number; duration?: string; polyline?: { encodedPolyline?: string };
      legs?: { startLocation?: { latLng?: { latitude: number; longitude: number } }; endLocation?: { latLng?: { latitude: number; longitude: number } } }[] }[];
  };
  const route = data.routes?.[0];
  const start = route?.legs?.[0]?.startLocation?.latLng;
  const end = route?.legs?.at(-1)?.endLocation?.latLng;
  const seconds = Number.parseInt(route?.duration ?? "", 10);
  if (!route?.distanceMeters || !start || !end || !Number.isFinite(seconds)) throw new MapsError("No route");
  const times = legs[tripType] ?? 1;
  return {
    distanceKm: Math.max(1, Math.ceil((route.distanceMeters * times) / 1000)),
    durationMinutes: Math.max(1, Math.ceil((seconds * (travelLegs[tripType] ?? 1)) / 60)),
    polyline: shortenPolyline(route.polyline?.encodedPolyline ?? ""),
    pickup: [round6(start.latitude), round6(start.longitude)],
    drop: [round6(end.latitude), round6(end.longitude)],
  };
}

// ------------------------------------------------------------ route lines
// Google's encoded polyline format: https://developers.google.com/maps/documentation/utilities/polylinealgorithm

function decodePolyline(encoded: string): [number, number][] {
  const points: [number, number][] = [];
  let index = 0, lat = 0, lng = 0;
  while (index < encoded.length) {
    for (const axis of [0, 1]) {
      let result = 0, shift = 0, byte: number;
      do {
        byte = encoded.charCodeAt(index++) - 63;
        if (Number.isNaN(byte) || byte < 0) return points;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20 && index < encoded.length);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += delta; else lng += delta;
    }
    points.push([lat, lng]);
  }
  return points;
}

function encodePolyline(points: [number, number][]): string {
  let out = "", lastLat = 0, lastLng = 0;
  const encodeValue = (value: number) => {
    let v = value < 0 ? ~(value << 1) : value << 1;
    while (v >= 0x20) { out += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; }
    out += String.fromCharCode(v + 63);
  };
  for (const [lat, lng] of points) { encodeValue(lat - lastLat); encodeValue(lng - lastLng); lastLat = lat; lastLng = lng; }
  return out;
}

/**
 * Keeps a route line short enough to draw on a map picture. Long trips have thousands of points,
 * more than a map address can carry, so every few points are dropped; start and end are always kept.
 */
export function shortenPolyline(encoded: string, maxLength = 6000): string {
  if (encoded.length <= maxLength) return encoded;
  const points = decodePolyline(encoded);
  if (points.length < 3) return "";
  for (let step = 2; step < points.length; step++) {
    const kept = points.filter((_, i) => i % step === 0);
    if (kept.at(-1) !== points.at(-1)) kept.push(points.at(-1)!);
    const result = encodePolyline(kept);
    if (result.length <= maxLength) return result;
  }
  return "";
}

// A dark map that matches the site.
const darkStyle = [
  "element:geometry|color:0x151a36", "element:labels.text.fill|color:0xa6abc9", "element:labels.text.stroke|color:0x0a0d1f",
  "feature:road|element:geometry|color:0x2a3160", "feature:road.highway|element:geometry|color:0x3b4280",
  "feature:water|element:geometry|color:0x0b1030", "feature:poi|visibility:off", "feature:transit|visibility:off",
];

/** A map picture of the route, with pickup, drop, and the vehicle if known. */
export async function fetchStaticMap(options: {
  polyline?: string | null; pickup?: [number, number] | null; drop?: [number, number] | null; vehicle?: [number, number] | null;
}): Promise<Response> {
  const query = new URLSearchParams({ size: "640x360", scale: "2", maptype: "roadmap", key });
  for (const style of darkStyle) query.append("style", style);
  // Routes saved before lines were shortened are shortened here, so long trips still show their road.
  const line = options.polyline ? shortenPolyline(options.polyline) : "";
  if (line) query.append("path", `color:0x38d9f8ff|weight:5|enc:${line}`);
  const point = (value: [number, number]) => `${value[0].toFixed(5)},${value[1].toFixed(5)}`;
  if (options.pickup) query.append("markers", `color:0x7be8a4|label:A|${point(options.pickup)}`);
  if (options.drop) query.append("markers", `color:0xff6b7a|label:B|${point(options.drop)}`);
  if (options.vehicle) query.append("markers", `color:0x8b5cf6|size:mid|${point(options.vehicle)}`);
  return fetch(`${urls.staticMap}?${query}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
}
