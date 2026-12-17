"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { checkAccess } from "@/lib/access";
import { databaseCode } from "@/lib/database-error";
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

const driver = z.object({
  id: field.optionalUuid,
  full_name: field.text(2, 80),
  phone: field.phone,
  email: field.optionalEmail,
  default_vehicle_id: field.optionalUuid,
  is_active: field.checkbox,
});

export async function saveDriver(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(driver, form);
  if (state) return state;
  if (!(await checkAccess("drivers"))) return { code: "NOT_ALLOWED" };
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
  licence_expiry: z.string().optional().transform((value) => value || null).refine((value) => !value || !Number.isNaN(Date.parse(value)), "date"),
  address: field.optional(300),
});

export async function saveIdentity(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(identity, form);
  if (state) return state;
  if (!(await checkAccess("drivers"))) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("driver_profiles").upsert(data, { onConflict: "driver_id" });
  return error ? failed(form, databaseCode(error)) : done();
}

/** Stores a photo or an identity document in the private bucket. */
export async function uploadDriverFile(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid, kind: z.enum(["photo", "document"], "INVALID_INPUT") }), form);
  if (state) return state;
  if (!(await checkAccess("drivers"))) return { code: "NOT_ALLOWED" };
  const isPhoto = data.kind === "photo";
  const file = await readUpload(form.get("file"), { pdf: !isPhoto, width: isPhoto ? 640 : 2000 });
  if (!file) return { code: isPhoto ? "FILE_IMAGE" : "FILE_DOCUMENT" };

  const supabase = await createClient();
  const { data: current } = await supabase.from("driver_profiles").select("photo_path, document_paths").eq("driver_id", data.id).maybeSingle();
  const documents: string[] = current?.document_paths ?? [];
  if (!isPhoto && documents.length >= 10) return { code: "TOO_MANY_FILES" };
  const path = `${data.id}/${file.name}`;
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file.data, { contentType: file.type });
  if (uploadError) return { code: databaseCode(uploadError) };
  const { error } = await supabase.from("driver_profiles").upsert(
    isPhoto ? { driver_id: data.id, photo_path: path } : { driver_id: data.id, document_paths: [...documents, path] },
    { onConflict: "driver_id" },
  );
  const unused = error ? path : isPhoto ? current?.photo_path : null;
  if (unused) await supabase.storage.from(BUCKET).remove([unused]);
  return error ? { code: databaseCode(error) } : done();
}

export async function deleteDriverFile(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid, path: field.text(1, 200) }), form);
  if (state) return state;
  if (!(await checkAccess("drivers"))) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: current } = await supabase.from("driver_profiles").select("document_paths").eq("driver_id", data.id).maybeSingle();
  const documents: string[] = current?.document_paths ?? [];
  // Only files listed on this driver can be removed.
  if (!documents.includes(data.path)) return { code: "NOT_FOUND" };
  const { error } = await supabase
    .from("driver_profiles").update({ document_paths: documents.filter((item) => item !== data.path) }).eq("driver_id", data.id);
  if (error) return { code: databaseCode(error) };
  await supabase.storage.from(BUCKET).remove([data.path]);
  return done();
}

/** Gives a driver their own sign-in, by invitation only. */
export async function inviteDriver(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  const account = await checkAccess("drivers");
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
