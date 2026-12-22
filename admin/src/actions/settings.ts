"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkOwner } from "@/lib/access";
import { databaseCode } from "@/lib/database-error";
import { failed, field, parseForm, type FormState } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

const done = (): FormState => {
  revalidatePath("/", "layout");
  return { ok: true };
};

const contact = z.object({
  phone: field.optionalPhone,
  whatsapp: field.optionalPhone,
  email: field.optionalEmail,
  address_en: field.optional(300),
  address_ta: field.optional(400),
  latitude: field.optionalNumber(-90, 90),
  longitude: field.optionalNumber(-180, 180),
  business_hours_en: field.optional(120),
  business_hours_ta: field.optional(160),
});

/** Contact details shown on the public website. */
export async function saveContact(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(contact, form);
  if (state) return state;
  if ((data.latitude === null) !== (data.longitude === null)) {
    return { ...failed(form, "CHECK_FIELDS"), errors: { [data.latitude === null ? "latitude" : "longitude"]: "number" } };
  }
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("company_settings").update(data).eq("id", true);
  return error ? failed(form, databaseCode(error)) : done();
}

const charges = z.object({
  cancellation_fee_percent: field.number(0, 100),
  tax_percent: field.number(0, 50),
  tax_label: field.text(1, 20),
});

/** Tax and cancellation fee, applied by the database to every new fare estimate. */
export async function saveCharges(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(charges, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("company_settings").update(data).eq("id", true);
  return error ? failed(form, databaseCode(error)) : done();
}

const tripTypes = ["one_way", "round_trip", "local_rental", "outstation", "multi_day", "airport"] as const;
const list = z.union([z.string(), z.array(z.string())]).optional().transform((value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]));
const rules = z.object({
  trip_types: list.pipe(z.array(z.enum(tripTypes, "INVALID_INPUT"))),
  cash_payment_enabled: field.checkbox,
  online_payment_enabled: field.checkbox,
  airport_transfers_enabled: field.checkbox,
  cancellation_cutoff_hours: field.whole(0, 720),
  minimum_notice_hours: field.whole(0, 720),
  payment_policy: z.enum(["full", "advance", "after_confirmation"], "required"),
  advance_percent: field.number(1, 100),
  location_interval_seconds: field.whole(5, 120),
});

/** Which trip types customers can choose, how they pay, and how often drivers report location. */
export async function saveBookingRules(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(rules, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { trip_types, ...values } = data;
  const { error } = await supabase.from("company_settings")
    .update({ ...values, disabled_trip_types: tripTypes.filter((type) => !trip_types.includes(type)) }).eq("id", true);
  return error ? failed(form, databaseCode(error)) : done();
}

const platforms = ["facebook", "instagram", "linkedin", "youtube"] as const;
const url = field.optional(300).refine((value) => !value || /^https:\/\/[^\s]+\.[^\s]+$/.test(value), "url");

export async function saveSocial(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ facebook: url, instagram: url, linkedin: url, youtube: url }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const kept = platforms.flatMap((platform) => (data[platform] ? [{ platform, url: data[platform] }] : []));
  const emptied = platforms.filter((platform) => !data[platform]);
  const results = await Promise.all([
    kept.length ? supabase.from("social_links").upsert(kept, { onConflict: "platform" }) : null,
    emptied.length ? supabase.from("social_links").delete().in("platform", emptied) : null,
  ]);
  const error = results.find((result) => result?.error)?.error;
  return error ? failed(form, databaseCode(error)) : done();
}
