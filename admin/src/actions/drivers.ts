"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { checkOwner } from "@/lib/access";
import { databaseCode } from "@/lib/database-error";
import { documentKinds, driverStatuses } from "@/lib/driver-options";
import { readUpload } from "@/lib/files";
import { failed, field, parseForm, type FormState } from "@/lib/form";
import { findOrInvite } from "@/lib/invite";
import { takeRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

const BUCKET = "driver-documents";

const done = (): FormState => {
  revalidatePath("/", "layout");
  return { ok: true };
};
const optionalDate = z.string().optional().transform((value) => value || null)
  .refine((value) => !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))), "date");

// Status is not here on purpose: it changes only through setDriverStatus, which checks the papers.
const driver = z.object({
  id: field.optionalUuid,
  full_name: field.text(2, 80),
  phone: field.phone,
  email: field.optionalEmail,
  employee_code: field.optional(30),
  experience_years: field.optionalNumber(0, 60).refine((value) => value === null || Number.isInteger(value), "number"),
  default_vehicle_id: field.optionalUuid,
});

export async function saveDriver(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(driver, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const { id, ...values } = data;
  const supabase = await createClient();
  if (id) {
    const { error } = await supabase.from("drivers").update(values).eq("id", id);
    return error ? failed(form, databaseCode(error)) : done();
  }
  const { data: created, error } = await supabase.from("drivers").insert(values).select("id").single();
  if (error) return failed(form, databaseCode(error));
  revalidatePath("/", "layout");
  redirect(`/drivers/${created.id}`);
}

const identity = z.object({
  driver_id: field.uuid,
  licence_number: field.optional(40),
  licence_expiry: optionalDate,
  date_of_birth: optionalDate,
  address: field.optional(300),
  emergency_contact_name: field.optional(80),
  emergency_contact_phone: field.optionalPhone,
});

export async function saveIdentity(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(identity, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("driver_profiles").upsert(data, { onConflict: "driver_id" });
  return error ? failed(form, databaseCode(error)) : done();
}

/** Replaces the driver's photo in the private bucket. */
export async function uploadDriverPhoto(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const file = await readUpload(form.get("file"), { width: 640 });
  if (!file) return { code: "FILE_IMAGE" };
  const supabase = await createClient();
  const { data: current } = await supabase.from("driver_profiles").select("photo_path").eq("driver_id", data.id).maybeSingle();
  const path = `${data.id}/${file.name}`;
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file.data, { contentType: file.type });
  if (uploadError) return { code: databaseCode(uploadError) };
  const { error } = await supabase.from("driver_profiles").upsert({ driver_id: data.id, photo_path: path }, { onConflict: "driver_id" });
  const unused = error ? path : current?.photo_path;
  if (unused) await supabase.storage.from(BUCKET).remove([unused]);
  return error ? { code: databaseCode(error) } : done();
}

const upload = z.object({ id: field.uuid, kind: z.enum(documentKinds, "required"), expires_on: optionalDate });

/** Stores a licence or verification paper. It waits for review before it counts. */
export async function uploadDriverDocument(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(upload, form);
  if (state) return state;
  const account = await checkOwner();
  if (!account) return { code: "NOT_ALLOWED" };
  const file = await readUpload(form.get("file"), { pdf: true, width: 2000 });
  if (!file) return failed(form, "FILE_DOCUMENT");
  const supabase = await createClient();
  const { count } = await supabase.from("driver_documents").select("id", { count: "exact", head: true }).eq("driver_id", data.id);
  if ((count ?? 0) >= 20) return failed(form, "TOO_MANY_FILES");
  const path = `${data.id}/${file.name}`;
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file.data, { contentType: file.type });
  if (uploadError) return failed(form, databaseCode(uploadError));
  const { error } = await supabase.from("driver_documents").insert({
    driver_id: data.id, kind: data.kind, file_path: path, expires_on: data.expires_on, uploaded_by: account.id,
  });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return failed(form, databaseCode(error));
  }
  return done();
}

export async function deleteDriverDocument(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: removed, error } = await supabase.from("driver_documents").delete().eq("id", data.id).select("file_path").maybeSingle();
  if (error) return { code: databaseCode(error) };
  if (!removed) return { code: "NOT_FOUND" };
  await supabase.storage.from(BUCKET).remove([removed.file_path]);
  return done();
}

const review = z.object({ id: field.uuid, status: z.enum(["approved", "rejected"], "required"), note: field.optional(300) });

export async function reviewDriverDocument(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(review, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_driver_document", { p_document: data.id, p_status: data.status, p_note: data.note });
  return error ? failed(form, databaseCode(error)) : done();
}

const status = z.object({ id: field.uuid, status: z.enum(driverStatuses, "required"), reason: field.optional(300) });

/** Approves, suspends, reactivates or rejects a driver. The database checks the licence first. */
export async function setDriverStatus(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(status, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_driver_status", { p_driver: data.id, p_status: data.status, p_reason: data.reason });
  return error ? failed(form, databaseCode(error)) : done();
}

/** Gives a driver their own sign-in to the driver portal, by invitation only. */
export async function inviteDriver(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  const account = await checkOwner();
  if (!account) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: record } = await supabase.from("drivers").select("full_name, email, user_id").eq("id", data.id).maybeSingle();
  if (!record) return { code: "NOT_FOUND" };
  if (record.user_id) return { code: "ACCOUNT_IN_USE" };
  if (!record.email) return { code: "EMAIL_NEEDED" };
  if (!(await takeRateLimit("invite", 20, 3600, account.id))) return { code: "RATE_LIMITED" };

  const result = await findOrInvite(record.email, record.full_name);
  if ("code" in result) return { code: result.code };
  const { error } = await supabase.rpc("link_driver_account", { p_driver: data.id, p_user: result.userId });
  return error ? { code: databaseCode(error) } : done();
}
