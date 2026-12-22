"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { businessSlugs, checkOwner } from "@/lib/access";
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
  category: field.optional(80),
  sizes: field.optional(200),
  specifications: field.optional(1500),
  price: field.optionalNumber(0, 99_999_999),
  price_unit: field.optional(40),
  stock_status: z.enum(["", "in_stock", "limited", "out_of_stock", "made_to_order"], "INVALID_INPUT").optional().transform((value) => value || null),
  sort_order: field.whole(0, 999),
  is_active: field.checkbox,
});

export async function saveOffering(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(offering, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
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
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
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
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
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
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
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
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: removed, error } = await supabase.from("testimonials").delete().eq("id", data.id).select("id");
  if (error) return { code: databaseCode(error) };
  return removed.length ? done() : { code: "NOT_ALLOWED" };
}

// ------------------------------------------------------------ enquiries
export async function answerEnquiry(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(
    z.object({ id: field.uuid, status: z.enum(["new", "in_progress", "responded", "closed"], "required"), response: field.optional(4000) }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: changed, error } = await supabase
    .from("customer_enquiries").update({ status: data.status, response: data.response }).eq("id", data.id).select("id");
  if (error) return failed(form, databaseCode(error));
  return changed.length ? done() : { code: "NOT_ALLOWED" };
}

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

/** Records the price offered. The database sends the customer a notification and keeps the history. */
export async function sendQuotation(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({
    id: field.uuid, amount: field.number(0.01, 9_999_999_999), valid_until: z.string("date").regex(isoDate, "date"), details: field.text(5, 2000),
  }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_quotation", { p_enquiry: data.id, p_amount: data.amount, p_valid_until: data.valid_until, p_details: data.details });
  return error ? failed(form, databaseCode(error)) : done();
}

// ------------------------------------------------------------ construction projects
const optionalDate = z.string().optional().transform((value) => value || null).refine((value) => !value || isoDate.test(value), "date");
const project = z.object({
  id: field.optionalUuid,
  title_en: field.text(2, 120),
  title_ta: field.optional(160),
  description_en: field.optional(2000),
  description_ta: field.optional(3000),
  category: field.optional(80),
  location: field.optional(120),
  status: z.enum(["planned", "in_progress", "on_hold", "completed"], "required"),
  started_on: optionalDate,
  completed_on: optionalDate,
  sort_order: field.whole(0, 999),
  is_published: field.checkbox,
});

export async function saveProject(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(project, form);
  if (state) return state;
  if (data.started_on && data.completed_on && data.completed_on < data.started_on) {
    return { ...failed(form, "CHECK_FIELDS"), errors: { completed_on: "dateOrder" } };
  }
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const { id, ...values } = data;
  const supabase = await createClient();
  const { error } = id ? await supabase.from("projects").update(values).eq("id", id) : await supabase.from("projects").insert(values);
  return error ? failed(form, databaseCode(error)) : done();
}

export async function deleteProject(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: images } = await supabase.from("project_images").select("path").eq("project_id", data.id);
  const { error } = await supabase.from("projects").delete().eq("id", data.id);
  if (error) return { code: databaseCode(error) };
  if (images?.length) await supabase.storage.from("media").remove(images.map(({ path }) => path));
  return done();
}

export async function uploadProjectImage(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const file = await readUpload(form.get("file"));
  if (!file) return { code: "FILE_IMAGE" };
  const supabase = await createClient();
  const { count } = await supabase.from("project_images").select("id", { count: "exact", head: true }).eq("project_id", data.id);
  if ((count ?? 0) >= 10) return { code: "TOO_MANY_FILES" };
  const path = `kalai-construction/projects/${file.name}`;
  const { error: uploadError } = await supabase.storage.from("media").upload(path, file.data, { contentType: file.type });
  if (uploadError) return { code: databaseCode(uploadError) };
  const { error } = await supabase.from("project_images").insert({ project_id: data.id, path });
  if (error) {
    await supabase.storage.from("media").remove([path]);
    return { code: databaseCode(error) };
  }
  return done();
}

export async function deleteProjectImage(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ image: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: removed, error } = await supabase.from("project_images").delete().eq("id", data.image).select("path").maybeSingle();
  if (error) return { code: databaseCode(error) };
  if (removed) await supabase.storage.from("media").remove([removed.path]);
  return done();
}
