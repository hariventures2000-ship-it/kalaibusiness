"use server";

import { revalidatePath } from "next/cache";
import { getFormatter, getLocale } from "next-intl/server";
import { after } from "next/server";
import { z } from "zod";
import { getAccount } from "@/lib/auth";
import { fromIndiaTime, tripTypes, type Fare, type TripDetails } from "@/lib/booking";
import { databaseCode } from "@/lib/database-error";
import { EMAIL, isPhone } from "@/lib/enquiry";
import type { Locale } from "@/i18n/routing";
import { sendBookingEmails } from "@/lib/mailer";
import { takeRateLimit } from "@/lib/rate-limit";
import { siteUrl } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";

type Failure = { ok: false; code: string; errors?: Record<string, string> };

const text = (min: number, max: number, problem: string) =>
  z.string().transform((value) => value.replace(/\s+/g, " ").trim()).pipe(z.string().min(min, problem).max(max, problem));
const wholeNumber = (min: number, max: number, problem: string) =>
  z.string().trim().regex(/^\d+$/, problem).transform(Number).pipe(z.number().min(min, problem).max(max, problem));
const indiaTime = (problem: string) =>
  z.string().transform((value, context) => {
    const date = fromIndiaTime(value);
    if (date) return date;
    context.addIssue(problem);
    return z.NEVER;
  });

// Each message is a key in the "errors" dictionary.
const journey = z.object({
  vehicleId: z.uuid("INVALID_INPUT"),
  tripType: z.enum(tripTypes, "INVALID_INPUT"),
  pickup: text(3, 200, "pickup"),
  drop: text(3, 200, "drop"),
  start: indiaTime("start"),
  end: z.string(),
  distance: z.union([z.literal("").transform(() => null), wholeNumber(1, 10_000, "distance")], "distance"),
}).transform((value, context) => {
  if (value.tripType === "one_way") return { ...value, end: null };
  const end = fromIndiaTime(value.end);
  if (end && end > value.start) return { ...value, end };
  context.addIssue({ code: "custom", path: ["end"], message: "end" });
  return z.NEVER;
});

const people = z.object({
  passengers: wholeNumber(1, 80, "passengers"),
  name: text(2, 80, "name"),
  phone: z.string().trim().refine(isPhone, "phone"),
  email: z.string().trim().toLowerCase().max(254, "email").regex(EMAIL, "email"),
  requirements: z.string().trim().max(1000, "INVALID_INPUT"),
  payment: z.enum(["pay_later", "cash"], "PAYMENT_METHOD_UNAVAILABLE"),
});

function invalid(...errors: (z.ZodError | undefined)[]): Failure {
  const fields: Record<string, string> = {};
  for (const issue of errors.flatMap((error) => error?.issues ?? [])) fields[String(issue.path[0])] ??= issue.message;
  return { ok: false, code: "CHECK_FIELDS", errors: fields };
}

async function activeCustomer() {
  const account = await getAccount();
  return account?.profile.status === "active" ? account : null;
}

/** Checks the journey and the vehicle's availability, and returns the database's fare estimate. */
export async function quoteTrip(trip: TripDetails): Promise<{ ok: true; fare: Fare } | Failure> {
  const account = await activeCustomer();
  if (!account) return { ok: false, code: "NOT_ALLOWED" };
  const details = journey.safeParse(trip);
  if (!details.success) return invalid(details.error);
  if (!(await takeRateLimit("quote", 60, 600, account.profile.id))) return { ok: false, code: "RATE_LIMITED" };

  const passengers = Number(trip.passengers);
  const { vehicleId, tripType, start, end, distance } = details.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("quote_trip", {
    p_vehicle: vehicleId,
    p_trip_type: tripType,
    p_starts_at: start.toISOString(),
    p_ends_at: end?.toISOString() ?? null,
    p_distance_km: distance,
    p_passengers: Number.isInteger(passengers) && passengers > 0 ? Math.min(passengers, 1000) : 1,
  });
  return error ? { ok: false, code: databaseCode(error) } : { ok: true, fare: data as Fare };
}

/** The database recalculates the fare and availability itself; nothing priced here is accepted. */
export async function createBooking(requestId: string, trip: TripDetails): Promise<{ ok: true; reference: string } | Failure> {
  const account = await activeCustomer();
  if (!account) return { ok: false, code: "NOT_ALLOWED" };
  const route = journey.safeParse(trip);
  const party = people.safeParse(trip);
  if (!route.success || !party.success) return invalid(route.error, party.error);
  if (!z.uuid().safeParse(requestId).success) return { ok: false, code: "INVALID_INPUT" };
  if (!(await takeRateLimit("booking", 10, 600, account.profile.id))) return { ok: false, code: "RATE_LIMITED" };

  const { vehicleId, tripType, pickup, drop, start, end, distance } = route.data;
  const { passengers, name, phone, email, requirements, payment } = party.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_booking", {
    p_request_id: requestId,
    p_vehicle: vehicleId,
    p_trip_type: tripType,
    p_pickup: pickup,
    p_drop: drop,
    p_starts_at: start.toISOString(),
    p_ends_at: end?.toISOString() ?? null,
    p_distance_km: distance,
    p_passengers: passengers,
    p_contact_name: name,
    p_contact_phone: phone,
    p_contact_email: email,
    p_requirements: requirements,
    p_payment_method: payment,
    p_passenger_names: [name],
  }).single<{ id: string; reference: string }>();
  if (error) return { ok: false, code: databaseCode(error) };

  const locale = (await getLocale()) as Locale;
  const format = await getFormatter();
  const { data: saved } = await supabase.from("bookings").select("vehicle_name").eq("id", data.id).single();
  // Sent after the customer has their answer. The booking does not depend on it.
  after(() =>
    sendBookingEmails({
      // The sign-in address, not the typed one, so nobody can be sent mail they did not ask for.
      locale, name, email: account.profile.email ?? email, reference: data.reference, vehicle: saved?.vehicle_name ?? "", pickup, drop,
      start: format.dateTime(start, { dateStyle: "full", timeStyle: "short" }),
      url: `${siteUrl}/${locale}/dashboard/travels/${data.reference}`,
    }),
  );
  revalidatePath("/[locale]/dashboard", "layout");
  return { ok: true, reference: data.reference };
}

export async function cancelBooking(bookingId: string, reason: string): Promise<{ ok: true } | Failure> {
  if (!(await activeCustomer())) return { ok: false, code: "NOT_ALLOWED" };
  if (!z.uuid().safeParse(bookingId).success) return { ok: false, code: "NOT_FOUND" };
  const supabase = await createClient();
  // The database checks that the booking belongs to this person and can still be cancelled.
  const { error } = await supabase.rpc("cancel_booking", { p_booking: bookingId, p_reason: String(reason).slice(0, 300) });
  if (error) return { ok: false, code: databaseCode(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  return { ok: true };
}
