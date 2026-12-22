"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { checkOwner } from "@/lib/access";
import { databaseCode } from "@/lib/database-error";
import { readUpload } from "@/lib/files";
import { failed, field, parseForm, type FormState } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

const done = (): FormState => {
  revalidatePath("/", "layout");
  return { ok: true };
};

const optionalDate = z.string().optional().transform((value) => value || null)
  .refine((value) => !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))), "date");

const vehicle = z.object({
  id: field.optionalUuid,
  category_id: field.uuid,
  name: field.text(2, 80),
  registration_number: field.optional(20).transform((value) => value?.toUpperCase() ?? null),
  seats: field.whole(1, 80),
  luggage_bags: field.optionalNumber(0, 100),
  has_ac: field.checkbox,
  features: field.optional(400).transform((value) => (value ?? "").split(",").map((item) => item.trim().slice(0, 40)).filter(Boolean).slice(0, 12)),
  description_en: field.optional(1000),
  description_ta: field.optional(1500),
  status: z.enum(["active", "inactive", "maintenance", "unavailable"], "required"),
  model: field.optional(80),
  online_booking: field.checkbox,
  insurance_number: field.optional(40),
  insurance_expiry: optionalDate,
  permit_number: field.optional(40),
  permit_expiry: optionalDate,
  fitness_number: field.optional(40),
  fitness_expiry: optionalDate,
});

export async function saveVehicle(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(vehicle, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const { id, ...values } = data;
  const supabase = await createClient();
  if (id) {
    const { error } = await supabase.from("vehicles").update(values).eq("id", id);
    return error ? failed(form, databaseCode(error)) : done();
  }
  const { data: created, error } = await supabase.from("vehicles").insert(values).select("id").single();
  if (error) return failed(form, databaseCode(error));
  revalidatePath("/", "layout");
  redirect(`/vehicles/${created.id}`);
}

/** Takes a vehicle out of use but keeps its records. The database refuses while it has open bookings. */
export async function archiveVehicle(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid, archive: z.enum(["yes", "no"], "INVALID_INPUT") }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("vehicles")
    .update({ status: "inactive", archived_at: data.archive === "yes" ? new Date().toISOString() : null }).eq("id", data.id);
  return error ? { code: databaseCode(error) } : done();
}

export async function deleteVehicle(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: images } = await supabase.from("vehicle_images").select("path").eq("vehicle_id", data.id);
  // Refused by the database when the vehicle has bookings; deactivate it instead.
  const { error } = await supabase.from("vehicles").delete().eq("id", data.id);
  if (error) return { code: databaseCode(error) };
  if (images?.length) await supabase.storage.from("media").remove(images.map(({ path }) => path));
  revalidatePath("/", "layout");
  redirect("/vehicles");
}

const money = field.number(0, 1_000_000);
const optionalMoney = field.optionalNumber(0, 1_000_000);
const pricing = z.object({
  vehicle_id: field.uuid,
  model: z.enum(["per_km", "hourly", "full_day"], "required"),
  rate: money,
  base_fare: money,
  per_stop_charge: money,
  discount_percent: field.number(0, 90),
  minimum_charge: money,
  included_km_per_day: field.optionalNumber(0, 1_000).pipe(z.int("number").nullable()),
  extra_km_rate: optionalMoney,
  driver_allowance_per_day: money,
  night_charge: money,
  waiting_rate_per_hour: optionalMoney,
  toll_charge: optionalMoney,
  parking_charge: optionalMoney,
  fee_label: field.optional(60),
  fee_amount: optionalMoney,
  is_active: field.checkbox,
});

export async function savePricing(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(pricing, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const { fee_label, fee_amount, ...values } = data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("vehicle_pricing")
    .upsert({ ...values, extra_fees: fee_label && fee_amount ? [{ label: fee_label, amount: fee_amount }] : [] }, { onConflict: "vehicle_id" });
  return error ? failed(form, databaseCode(error)) : done();
}

export async function uploadVehicleImage(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const file = await readUpload(form.get("file"));
  if (!file) return { code: "FILE_IMAGE" };
  const supabase = await createClient();
  const { count } = await supabase.from("vehicle_images").select("id", { count: "exact", head: true }).eq("vehicle_id", data.id);
  if ((count ?? 0) >= 10) return { code: "TOO_MANY_FILES" };
  const path = `kalai-travels/vehicles/${data.id}/${file.name}`;
  const { error: uploadError } = await supabase.storage.from("media").upload(path, file.data, { contentType: file.type });
  if (uploadError) return { code: databaseCode(uploadError) };
  const { error } = await supabase.from("vehicle_images").insert({ vehicle_id: data.id, path, sort_order: count ?? 0 });
  if (error) {
    await supabase.storage.from("media").remove([path]);
    return { code: databaseCode(error) };
  }
  return done();
}

export async function deleteVehicleImage(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ image: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: removed, error } = await supabase.from("vehicle_images").delete().eq("id", data.image).select("path").maybeSingle();
  if (error) return { code: databaseCode(error) };
  if (removed) await supabase.storage.from("media").remove([removed.path]);
  return done();
}

export async function blockVehicle(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ vehicle: field.uuid, from: field.moment, to: field.moment, reason: field.optional(200) }), form);
  if (state) return state;
  if (data.to <= data.from) return { ...failed(form, "CHECK_FIELDS"), errors: { to: "dateOrder" } };
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("vehicle_availability").insert({ vehicle_id: data.vehicle, period: `[${data.from},${data.to})`, reason: data.reason });
  return error ? failed(form, databaseCode(error)) : done();
}

export async function unblockVehicle(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ block: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("vehicle_availability").delete().eq("id", data.block);
  return error ? { code: databaseCode(error) } : done();
}

const category = z.object({
  id: field.optionalUuid,
  vehicle_group: z.enum(["car", "tempo_traveller", "minivan", "bus"], "required"),
  name_en: field.text(2, 80),
  name_ta: field.optional(120),
  sort_order: field.whole(0, 999),
  is_active: field.checkbox,
});

export async function saveCategory(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(category, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const { id, ...values } = data;
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("vehicle_categories").update(values).eq("id", id)
    : await supabase.from("vehicle_categories").insert(values);
  return error ? failed(form, databaseCode(error)) : done();
}
