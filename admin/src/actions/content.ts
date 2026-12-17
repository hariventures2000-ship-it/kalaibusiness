"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { businessSlugs, checkAccess } from "@/lib/access";
import { databaseCode } from "@/lib/database-error";
import { readUpload } from "@/lib/files";
import { failed, field, parseForm, type FormState } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

const business = z.enum(businessSlugs, "required");
const done = (): FormState => {
  revalidatePath("/", "layout");
  return { ok: true };
};

// ------------------------------------------------------------ services and products
const offering = z.object({
  id: field.optionalUuid,
  business_slug: business,
  kind: z.enum(["service", "product"], "required"),
  name_en: field.text(2, 120),
  name_ta: field.optional(160),
  description_en: field.optional(1000),
  description_ta: field.optional(1500),
  price_note: field.optional(120),
  sort_order: field.whole(0, 999),
  is_active: field.checkbox,
});

export async function saveOffering(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(offering, form);
  if (state) return state;
  if (!(await checkAccess(data.business_slug))) return { code: "NOT_ALLOWED" };
  const { id, ...values } = data;
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("business_services").update(values).eq("id", id).eq("business_slug", values.business_slug)
    : await supabase.from("business_services").insert(values);
  return error ? failed(form, databaseCode(error)) : done();
}

export async function uploadOfferingImage(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid, business }), form);
  if (state) return state;
  if (!(await checkAccess(data.business))) return { code: "NOT_ALLOWED" };
  const file = await readUpload(form.get("file"));
  if (!file) return { code: "FILE_IMAGE" };
  const supabase = await createClient();
  const { data: current } = await supabase.from("business_services").select("image_path").eq("id", data.id).eq("business_slug", data.business).maybeSingle();
  if (!current) return { code: "NOT_FOUND" };
  const path = `${data.business}/services/${file.name}`;
  const { error: uploadError } = await supabase.storage.from("media").upload(path, file.data, { contentType: file.type });
  if (uploadError) return { code: databaseCode(uploadError) };
  const { error } = await supabase.from("business_services").update({ image_path: path }).eq("id", data.id);
  const unused = error ? path : current.image_path;
  if (unused) await supabase.storage.from("media").remove([unused]);
  return error ? { code: databaseCode(error) } : done();
}

export async function deleteOffering(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid, business }), form);
  if (state) return state;
  if (!(await checkAccess(data.business))) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: removed, error } = await supabase
    .from("business_services").delete().eq("id", data.id).eq("business_slug", data.business).select("image_path").maybeSingle();
  if (error) return { code: databaseCode(error) };
  if (removed?.image_path) await supabase.storage.from("media").remove([removed.image_path]);
  return done();
}

// ------------------------------------------------------------ reviews
const review = z.object({
  id: field.optionalUuid,
  business_slug: business,
  customer_name: field.text(2, 80),
  review: field.text(5, 1000),
  rating: field.whole(1, 5),
  is_published: field.checkbox,
});

export async function saveReview(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(review, form);
  if (state) return state;
  if (!(await checkAccess(data.business_slug))) return { code: "NOT_ALLOWED" };
  const { id, ...values } = data;
  const supabase = await createClient();
  const { data: saved, error } = id
    ? await supabase.from("testimonials").update(values).eq("id", id).select("id")
    : await supabase.from("testimonials").insert(values).select("id");
  if (error) return failed(form, databaseCode(error));
  return saved.length ? done() : { code: "NOT_ALLOWED" };
}

export async function deleteReview(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkAccess("staff"))) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  // Row level security limits this to reviews of businesses the caller manages.
  const { data: removed, error } = await supabase.from("testimonials").delete().eq("id", data.id).select("id");
  if (error) return { code: databaseCode(error) };
  return removed.length ? done() : { code: "NOT_ALLOWED" };
}

// ------------------------------------------------------------ enquiries
export async function answerEnquiry(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(
    z.object({ id: field.uuid, status: z.enum(["new", "in_progress", "responded", "closed"], "required"), response: field.optional(4000) }), form);
  if (state) return state;
  if (!(await checkAccess("staff"))) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: changed, error } = await supabase
    .from("customer_enquiries").update({ status: data.status, response: data.response }).eq("id", data.id).select("id");
  if (error) return failed(form, databaseCode(error));
  return changed.length ? done() : { code: "NOT_ALLOWED" };
}
