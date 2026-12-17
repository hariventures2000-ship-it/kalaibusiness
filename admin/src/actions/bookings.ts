"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkAccess } from "@/lib/access";
import { databaseCode } from "@/lib/database-error";
import { failed, field, parseForm, type FormState } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

/**
 * Every change to a booking is one database function, which checks the caller's permission,
 * the booking's status, and that the vehicle and driver are free, all in one step.
 */
async function call(name: string, args: Record<string, unknown>, form: FormData): Promise<FormState> {
  if (!(await checkAccess("kalai-travels"))) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc(name, args);
  if (error) return failed(form, databaseCode(error));
  revalidatePath("/", "layout");
  return { ok: true };
}

const only = z.object({ booking: field.uuid });

export async function confirmBooking(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only, form);
  return state ?? call("confirm_booking", { p_booking: data.booking }, form);
}

export async function rejectBooking(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ reason: field.optional(300) }), form);
  return state ?? call("reject_booking", { p_booking: data.booking, p_reason: data.reason }, form);
}

export async function cancelBooking(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ reason: field.optional(300) }), form);
  return state ?? call("cancel_booking", { p_booking: data.booking, p_reason: data.reason }, form);
}

export async function assignBooking(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ vehicle: field.uuid, driver: field.optionalUuid }), form);
  return state ?? call("assign_booking", { p_booking: data.booking, p_vehicle: data.vehicle, p_driver: data.driver }, form);
}

export async function moveTrip(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ status: z.enum(["trip_started", "trip_completed"], "INVALID_STATUS") }), form);
  return state ?? call("set_trip_status", { p_booking: data.booking, p_status: data.status }, form);
}

export async function setFinalFare(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ amount: field.number(0, 10_000_000) }), form);
  return state ?? call("set_final_fare", { p_booking: data.booking, p_amount: data.amount }, form);
}

export async function recordCash(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ amount: field.number(1, 10_000_000), note: field.optional(200) }), form);
  return state ?? call("record_cash_payment", { p_booking: data.booking, p_amount: data.amount, p_note: data.note }, form);
}

/** A driver moves their own trip forward. The database refuses trips that are not theirs. */
export async function driverMoveTrip(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ status: z.enum(["trip_started", "trip_completed"], "INVALID_STATUS") }), form);
  if (state) return state;
  if (!(await checkAccess("driver"))) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("driver_update_trip", { p_booking: data.booking, p_status: data.status });
  if (error) return { code: databaseCode(error) };
  revalidatePath("/trips");
  return { ok: true };
}
