"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { checkDriver } from "@/lib/access";
import { databaseCode } from "@/lib/database-error";
import { failed, field, parseForm, type FormState } from "@/lib/form";
import { takeRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

const steps = ["driver_accepted", "driver_en_route", "driver_arrived", "trip_started", "trip_completed"] as const;
const only = z.object({ booking: field.uuid });

/**
 * Moves the driver's own trip one step on. The database checks that the trip is theirs,
 * that they are an active driver, and that the step follows from the current status.
 */
export async function moveTrip(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ status: z.enum(steps, "INVALID_STATUS") }), form);
  if (state) return state;
  const account = await checkDriver();
  if (!account) return { code: "NOT_ALLOWED" };
  if (!(await takeRateLimit("trip-step", 60, 600, account.id))) return { code: "RATE_LIMITED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("driver_update_trip", { p_booking: data.booking, p_status: data.status });
  if (error) return { code: databaseCode(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Hands back a trip the driver cannot take. Staff are told at once and assign someone else. */
export async function declineTrip(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ reason: field.text(3, 300) }), form);
  if (state) return state;
  const account = await checkDriver();
  if (!account) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("driver_decline_trip", { p_booking: data.booking, p_reason: data.reason });
  if (error) return failed(form, databaseCode(error));
  revalidatePath("/", "layout");
  // The trip leaves the driver's list, so the confirmation is shown on the list itself.
  redirect("/assignments?declined=1");
}

/** Tells the team about a problem on one of the driver's trips. */
export async function reportIssue(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(only.extend({ message: field.text(5, 1000) }), form);
  if (state) return state;
  const account = await checkDriver();
  if (!account) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("driver_report_issue", { p_booking: data.booking, p_message: data.message });
  return error ? failed(form, databaseCode(error)) : { ok: true };
}

/** Marks the driver's own notifications as read. */
export async function markAllRead(): Promise<FormState> {
  const account = await checkDriver(false);
  if (!account) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", account.id).is("read_at", null);
  if (error) return { code: "GENERIC" };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** A driver keeps their phone number up to date; staff and customers see it on the trip. */
export async function updatePhone(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ phone: field.phone }), form);
  if (state) return state;
  const account = await checkDriver(false);
  if (!account) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ phone: data.phone }).eq("id", account.id);
  if (error) return failed(form, databaseCode(error));
  if (account.canOperate) {
    const { error: driverError } = await supabase.rpc("driver_update_phone", { p_phone: data.phone });
    if (driverError) return failed(form, databaseCode(driverError));
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
