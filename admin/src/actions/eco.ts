"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { checkOwner } from "@/lib/access";
import { databaseCode } from "@/lib/database-error";
import { ECO, orderStatuses, slugify, stockReasons } from "@/lib/eco";
import { readUpload } from "@/lib/files";
import { failed, field, parseForm, type FormState } from "@/lib/form";
import { createRefund, isRazorpayConfigured, RazorpayError } from "@/lib/razorpay";
import { takeRateLimit } from "@/lib/rate-limit";
import { createClient, createServiceClient } from "@/lib/supabase/server";

const done = (): FormState => {
  revalidatePath("/", "layout");
  return { ok: true };
};

const slug = z.string().optional().transform((value) => slugify(value ?? "")).pipe(z.string().min(2, "slug").max(90, "slug"));
const optionalDate = z.string().optional().transform((value) => value || null)
  .refine((value) => !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))), "date");
const optionalMoment = z.string().optional().transform((value, context) => {
  if (!value) return null;
  const date = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? new Date(`${value}:00+05:30`) : null;
  if (date && !Number.isNaN(date.getTime())) return date.toISOString();
  context.addIssue("date");
  return z.NEVER;
});
const uuidList = z.union([z.string(), z.array(z.string())]).optional()
  .transform((value) => (Array.isArray(value) ? value : value ? [value] : []).filter((item) => z.uuid().safeParse(item).success));

/** Uploads a checked picture into the store's folder of the media bucket. */
async function upload(form: FormData, folder: string, width = 1600): Promise<{ path: string } | { code: string }> {
  const file = await readUpload(form.get("file"), { width });
  if (!file) return { code: "FILE_IMAGE" };
  const supabase = await createClient();
  const path = `${ECO}/${folder}/${file.name}`;
  const { error } = await supabase.storage.from("media").upload(path, file.data, { contentType: file.type });
  return error ? { code: databaseCode(error) } : { path };
}

async function removeFiles(paths: (string | null | undefined)[]) {
  const list = paths.filter((path): path is string => Boolean(path));
  if (list.length) await (await createClient()).storage.from("media").remove(list);
}

// ================================================================ products
const product = z.object({
  id: field.optionalUuid,
  category_id: field.uuid,
  name_en: field.text(2, 140),
  name_ta: field.optional(200),
  slug,
  brand: field.optional(80),
  short_description: field.optional(300),
  description: field.optional(5000),
  material: field.optional(120),
  product_type: field.optional(80),
  eco_info: field.optional(1000),
  certifications: field.optional(500),
  manufacturing: field.optional(500),
  origin_country: field.text(2, 60),
  specifications: field.optional(3000),
  keywords: field.optional(300),
  hsn_code: field.optional(8).refine((value) => !value || /^[0-9]{4,8}$/.test(value), "hsn"),
  gst_rate: field.number(0, 28),
  is_featured: field.checkbox,
  is_best_seller: field.checkbox,
  is_new_arrival: field.checkbox,
});

export async function saveProduct(_: FormState, form: FormData): Promise<FormState> {
  if (!form.get("slug")) form.set("slug", String(form.get("name_en") ?? ""));
  const { data, state } = parseForm(product, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const { id, ...values } = data;
  const supabase = await createClient();
  if (id) {
    const { error } = await supabase.from("eco_products").update(values).eq("id", id);
    return error ? failed(form, databaseCode(error)) : done();
  }
  const { data: created, error } = await supabase.from("eco_products").insert(values).select("id").single();
  if (error) return failed(form, databaseCode(error));
  revalidatePath("/", "layout");
  redirect(`/eco/products/${created.id}?created=1`);
}

/** Publishing needs at least one active pack with a price, so the store never shows a product that cannot be bought. */
export async function setProductStatus(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid, status: z.enum(["draft", "published", "archived"], "INVALID_INPUT") }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  if (data.status === "published") {
    const { count } = await supabase.from("eco_product_variants").select("id", { count: "exact", head: true }).eq("product_id", data.id).eq("is_active", true);
    if (!count) return { code: "NEEDS_VARIANT" };
  }
  const { error } = await supabase.from("eco_products").update({ status: data.status }).eq("id", data.id);
  return error ? { code: databaseCode(error) } : done();
}

/** Deletes a product that was never ordered. One with orders is archived instead, so invoices keep working. */
export async function deleteProduct(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: images } = await supabase.from("eco_product_images").select("path").eq("product_id", data.id);
  const { error } = await supabase.from("eco_products").delete().eq("id", data.id);
  if (error) {
    if (databaseCode(error) !== "IN_USE") return { code: databaseCode(error) };
    const { error: archiveError } = await supabase.from("eco_products").update({ status: "archived" }).eq("id", data.id);
    return archiveError ? { code: databaseCode(archiveError) } : { ...done(), code: "ARCHIVED_INSTEAD" };
  }
  await removeFiles((images ?? []).map(({ path }) => path));
  revalidatePath("/", "layout");
  redirect("/eco/products");
}

// ================================================================ packs (variants)
const variant = z.object({
  id: field.optionalUuid,
  product_id: field.uuid,
  sku: z.string("sku").trim().regex(/^[A-Za-z0-9._-]{2,40}$/, "sku"),
  name: field.text(1, 80),
  size: field.optional(40),
  pack_size: field.optionalNumber(1, 1_000_000),
  price: field.number(0.01, 9_999_999),
  compare_at_price: field.optionalNumber(0.01, 9_999_999),
  stock: field.optionalNumber(0, 1_000_000),
  low_stock_threshold: field.whole(0, 1_000_000),
  min_quantity: field.whole(1, 10_000),
  max_quantity: field.optionalNumber(1, 10_000),
  weight_grams: field.optionalNumber(1, 1_000_000),
  dimensions: field.optional(60),
  color: field.optional(40),
  barcode: field.optional(40).refine((value) => !value || /^[0-9A-Za-z-]{4,40}$/.test(value), "barcode"),
  purchase_cost: field.optionalNumber(0, 9_999_999),
  sort_order: field.whole(0, 1000),
  is_active: field.checkbox,
}).superRefine((value, context) => {
  if (value.compare_at_price !== null && value.compare_at_price < value.price) context.addIssue({ code: "custom", path: ["compare_at_price"], message: "compareAt" });
  if (value.max_quantity !== null && value.max_quantity < value.min_quantity) context.addIssue({ code: "custom", path: ["max_quantity"], message: "maxQuantity" });
  if (value.stock !== null && !Number.isInteger(value.stock)) context.addIssue({ code: "custom", path: ["stock"], message: "number" });
});

/** Stock is set once, when a pack is added. After that it changes only through Inventory, so every change is recorded. */
export async function saveVariant(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(variant, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const { id, purchase_cost, stock, ...values } = data;
  const supabase = await createClient();
  let variantId = id;
  if (id) {
    const { error } = await supabase.from("eco_product_variants").update(values).eq("id", id).eq("product_id", data.product_id);
    if (error) return failed(form, databaseCode(error));
  } else {
    const { data: created, error } = await supabase.from("eco_product_variants").insert({ ...values, stock: stock ?? 0 }).select("id").single();
    if (error) return failed(form, databaseCode(error));
    variantId = created.id;
  }
  const { error } = purchase_cost === null
    ? await supabase.from("eco_variant_costs").delete().eq("variant_id", variantId!)
    : await supabase.from("eco_variant_costs").upsert({ variant_id: variantId!, purchase_cost });
  return error ? failed(form, databaseCode(error)) : done();
}

export async function deleteVariant(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("eco_product_variants").delete().eq("id", data.id);
  if (!error) return done();
  // Ordered before: keep it for the order records and hide it from the store.
  if (databaseCode(error) !== "IN_USE") return { code: databaseCode(error) };
  const { error: hideError } = await supabase.from("eco_product_variants").update({ is_active: false }).eq("id", data.id);
  return hideError ? { code: databaseCode(hideError) } : { ...done(), code: "HIDDEN_INSTEAD" };
}

// ================================================================ pictures
export async function uploadProductImage(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ product_id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { count } = await supabase.from("eco_product_images").select("id", { count: "exact", head: true }).eq("product_id", data.product_id);
  if ((count ?? 0) >= 12) return { code: "TOO_MANY_FILES" };
  const uploaded = await upload(form, `products/${data.product_id}`);
  if ("code" in uploaded) return uploaded;
  const { error } = await supabase.from("eco_product_images").insert({ product_id: data.product_id, path: uploaded.path, sort_order: (count ?? 0) + 1 });
  if (error) {
    await removeFiles([uploaded.path]);
    return { code: databaseCode(error) };
  }
  return done();
}

export async function saveProductImage(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid, alt: field.optional(160), variant_id: field.optionalUuid, primary: field.checkbox }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("eco_product_images").update({ alt: data.alt, variant_id: data.variant_id, ...(data.primary && { sort_order: 0 }) }).eq("id", data.id);
  if (error) return { code: databaseCode(error) };
  if (data.primary) {
    // Push the others after it, keeping their order.
    const { data: image } = await supabase.from("eco_product_images").select("product_id").eq("id", data.id).single();
    const { data: others } = await supabase.from("eco_product_images").select("id").eq("product_id", image!.product_id).neq("id", data.id).order("sort_order").order("created_at");
    await Promise.all((others ?? []).map((other, index) => supabase.from("eco_product_images").update({ sort_order: index + 1 }).eq("id", other.id)));
  }
  return done();
}

export async function deleteProductImage(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: removed, error } = await supabase.from("eco_product_images").delete().eq("id", data.id).select("path").maybeSingle();
  if (error) return { code: databaseCode(error) };
  await removeFiles([removed?.path]);
  return done();
}

// ================================================================ categories
const category = z.object({
  id: field.optionalUuid,
  parent_id: field.optionalUuid,
  name_en: field.text(2, 80),
  name_ta: field.optional(120),
  slug,
  description: field.optional(500),
  sort_order: field.whole(0, 1000),
  is_active: field.checkbox,
});

export async function saveCategory(_: FormState, form: FormData): Promise<FormState> {
  if (!form.get("slug")) form.set("slug", String(form.get("name_en") ?? ""));
  const { data, state } = parseForm(category, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const { id, ...values } = data;
  if (id && values.parent_id === id) return failed(form, "INVALID_INPUT");
  const supabase = await createClient();
  const { error } = id ? await supabase.from("eco_categories").update(values).eq("id", id) : await supabase.from("eco_categories").insert(values);
  return error ? failed(form, databaseCode(error)) : done();
}

/** Refused while products or subcategories use it (IN_USE). */
export async function deleteCategory(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: removed, error } = await supabase.from("eco_categories").delete().eq("id", data.id).select("image_path").maybeSingle();
  if (error) return { code: databaseCode(error) };
  await removeFiles([removed?.image_path]);
  return done();
}

export async function uploadCategoryImage(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: current } = await supabase.from("eco_categories").select("image_path").eq("id", data.id).maybeSingle();
  if (!current) return { code: "NOT_FOUND" };
  const uploaded = await upload(form, "categories", 1200);
  if ("code" in uploaded) return uploaded;
  const { error } = await supabase.from("eco_categories").update({ image_path: uploaded.path }).eq("id", data.id);
  await removeFiles([error ? uploaded.path : current.image_path]);
  return error ? { code: databaseCode(error) } : done();
}

// ================================================================ orders
export async function setOrderStatus(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid, status: z.enum(orderStatuses, "INVALID_INPUT"), note: field.optional(300) }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("eco_set_order_status", { p_order: data.id, p_status: data.status, p_note: data.note });
  return error ? failed(form, databaseCode(error)) : done();
}

export async function saveShipment(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({
    id: field.uuid, courier: field.optional(80), tracking_number: field.optional(60),
    tracking_url: field.optional(300).refine((value) => !value || /^https:\/\/[^\s]+$/.test(value), "url"),
    estimated_delivery: optionalDate,
  }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("eco_update_shipment", {
    p_order: data.id, p_courier: data.courier ?? "", p_tracking_number: data.tracking_number ?? "", p_tracking_url: data.tracking_url ?? "", p_estimated: data.estimated_delivery,
  });
  return error ? failed(form, databaseCode(error)) : done();
}

/**
 * Refunds part or all of an online payment. The database checks the amount and records the refund
 * first; Razorpay is then asked to send the money, and its answer (now, or later by webhook) settles it.
 */
export async function refundOrder(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid, amount: field.number(1, 9_999_999), reason: field.text(3, 300) }), form);
  if (state) return state;
  const owner = await checkOwner();
  if (!owner) return { code: "NOT_ALLOWED" };
  // Both are needed before anything is recorded: Razorpay sends the money, the service key records its answer.
  const service = createServiceClient();
  if (!isRazorpayConfigured || !service) return failed(form, "PAYMENT_NOT_CONFIGURED");
  if (!(await takeRateLimit("eco-refund", 20, 600, owner.id))) return failed(form, "RATE_LIMITED");
  const supabase = await createClient();
  const { data: made, error } = await supabase.rpc("eco_request_refund", { p_order: data.id, p_amount: data.amount, p_reason: data.reason });
  if (error) return failed(form, databaseCode(error));
  const refund = made as { refund_id: string; provider_payment_id: string; amount: number };
  try {
    const sent = await createRefund(refund.provider_payment_id, Number(refund.amount), { refund_id: refund.refund_id, business: ECO });
    await service.rpc("eco_update_refund", {
      p_refund: refund.refund_id, p_provider_refund_id: sent.id,
      p_status: sent.status === "processed" ? "processed" : sent.status === "failed" ? "failed" : "processing", p_reason: null,
    });
  } catch (problem) {
    console.error("[eco-refunds]", problem instanceof RazorpayError ? `${problem.status} ${problem.code}` : (problem as Error).message);
    await service.rpc("eco_update_refund", { p_refund: refund.refund_id, p_provider_refund_id: null, p_status: "failed", p_reason: "The payment provider refused the refund." });
    return { code: "REFUND_FAILED" };
  }
  return done();
}

// ================================================================ stock
export async function adjustStock(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({
    variant_id: field.uuid,
    change: z.string("number").trim().regex(/^-?\d+$/, "number").transform(Number).pipe(z.number().int().min(-1_000_000, "number").max(1_000_000, "number").refine((value) => value !== 0, "number")),
    reason: z.enum(stockReasons, "required"),
    note: field.optional(300),
  }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("eco_adjust_stock", { p_variant: data.variant_id, p_change: data.change, p_reason: data.reason, p_note: data.note });
  return error ? failed(form, databaseCode(error)) : done();
}

// ================================================================ coupons
const coupon = z.object({
  id: field.optionalUuid,
  code: z.string("required").trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, "couponCode"),
  description: field.optional(200),
  kind: z.enum(["percent", "fixed", "free_shipping"], "required"),
  value: field.optionalNumber(0, 9_999_999).transform((value) => value ?? 0),
  min_order: field.optionalNumber(0, 9_999_999).transform((value) => value ?? 0),
  max_discount: field.optionalNumber(0.01, 9_999_999),
  starts_at: optionalMoment,
  ends_at: optionalMoment,
  usage_limit: field.optionalNumber(1, 10_000_000),
  per_customer_limit: field.optionalNumber(1, 10_000),
  category_ids: uuidList,
  product_ids: uuidList,
  is_active: field.checkbox,
}).superRefine((value, context) => {
  if (value.kind === "percent" && (value.value <= 0 || value.value > 100)) context.addIssue({ code: "custom", path: ["value"], message: "percent" });
  if (value.kind === "fixed" && value.value <= 0) context.addIssue({ code: "custom", path: ["value"], message: "number" });
  if (value.starts_at && value.ends_at && value.ends_at <= value.starts_at) context.addIssue({ code: "custom", path: ["ends_at"], message: "dateOrder" });
});

export async function saveCoupon(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(coupon, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const { id, ...values } = data;
  const row = { ...values, value: values.kind === "free_shipping" ? 0 : values.value };
  const supabase = await createClient();
  const { error } = id ? await supabase.from("eco_coupons").update(row).eq("id", id) : await supabase.from("eco_coupons").insert(row);
  return error ? failed(form, databaseCode(error)) : done();
}

/** A coupon that was used is switched off instead, so past orders keep their record. */
export async function deleteCoupon(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: used } = await supabase.from("eco_coupons").select("used_count").eq("id", data.id).maybeSingle();
  const { error } = used?.used_count
    ? await supabase.from("eco_coupons").update({ is_active: false }).eq("id", data.id)
    : await supabase.from("eco_coupons").delete().eq("id", data.id);
  return error ? { code: databaseCode(error) } : done();
}

// ================================================================ reviews
export async function moderateReview(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid, status: z.enum(["approved", "rejected", "hidden", "pending"], "INVALID_INPUT") }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("eco_reviews").update({ status: data.status }).eq("id", data.id);
  return error ? { code: databaseCode(error) } : done();
}

// ================================================================ settings
const settings = z.object({
  store_enabled: field.checkbox,
  announcement: field.optional(200),
  hero_title: field.optional(120),
  hero_text: field.optional(300),
  shipping_charge: field.number(0, 99_999),
  free_shipping_threshold: field.optionalNumber(0, 9_999_999),
  online_payment_enabled: field.checkbox,
  cod_enabled: field.checkbox,
  cod_max_amount: field.optionalNumber(1, 9_999_999),
  prices_include_gst: field.checkbox,
  restrict_pincodes: field.checkbox,
  default_delivery_days: field.whole(1, 60),
  payment_window_minutes: field.whole(10, 1440),
  return_window_days: field.whole(0, 60),
  legal_name: field.optional(120),
  gstin: field.optional(15).transform((value) => value?.toUpperCase() ?? null).refine((value) => !value || /^[0-9]{2}[A-Z0-9]{13}$/.test(value), "gstin"),
  business_address: field.optional(300),
  seller_state: field.text(2, 60),
  invoice_prefix: z.string("required").trim().toUpperCase().regex(/^[A-Z0-9-]{1,10}$/, "invoicePrefix"),
  support_email: field.optionalEmail,
  support_phone: field.optionalPhone,
});

export async function saveStoreSettings(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(settings, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("eco_store_settings").update(data).eq("id", true);
  return error ? failed(form, databaseCode(error)) : done();
}

export async function uploadHeroImage(_: FormState, form: FormData): Promise<FormState> {
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: current } = await supabase.from("eco_store_settings").select("hero_image_path").eq("id", true).single();
  const uploaded = await upload(form, "hero", 2000);
  if ("code" in uploaded) return uploaded;
  const { error } = await supabase.from("eco_store_settings").update({ hero_image_path: uploaded.path }).eq("id", true);
  await removeFiles([error ? uploaded.path : current?.hero_image_path]);
  return error ? { code: databaseCode(error) } : done();
}

export async function removeHeroImage(): Promise<FormState> {
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: current } = await supabase.from("eco_store_settings").select("hero_image_path").eq("id", true).single();
  const { error } = await supabase.from("eco_store_settings").update({ hero_image_path: null }).eq("id", true);
  if (error) return { code: databaseCode(error) };
  await removeFiles([current?.hero_image_path]);
  return done();
}

// ================================================================ pincodes
export async function savePincode(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({
    pincode: z.string("pincode").trim().regex(/^[1-9][0-9]{5}$/, "pincode"),
    area: field.optional(80),
    delivery_days: field.optionalNumber(1, 60),
    extra_charge: field.optionalNumber(0, 99_999).transform((value) => value ?? 0),
    cod_available: field.checkbox,
    is_active: field.checkbox,
  }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("eco_pincodes").upsert(data);
  return error ? failed(form, databaseCode(error)) : done();
}

export async function deletePincode(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ pincode: z.string().regex(/^[1-9][0-9]{5}$/, "pincode") }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("eco_pincodes").delete().eq("pincode", data.pincode);
  return error ? { code: databaseCode(error) } : done();
}

// ================================================================ banners
const banner = z.object({
  id: field.optionalUuid,
  placement: z.enum(["hero", "offer"], "required"),
  title: field.text(2, 120),
  subtitle: field.optional(300),
  link_url: field.optional(300).refine((value) => !value || /^\/[A-Za-z0-9/_?=&.%-]*$/.test(value), "linkPath"),
  button_label: field.optional(40),
  sort_order: field.whole(0, 1000),
  starts_at: optionalMoment,
  ends_at: optionalMoment,
  is_published: field.checkbox,
}).refine((value) => !value.starts_at || !value.ends_at || value.ends_at > value.starts_at, { path: ["ends_at"], message: "dateOrder" });

export async function saveBanner(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(banner, form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const { id, ...values } = data;
  const supabase = await createClient();
  const { error } = id ? await supabase.from("eco_banners").update(values).eq("id", id) : await supabase.from("eco_banners").insert(values);
  return error ? failed(form, databaseCode(error)) : done();
}

export async function deleteBanner(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: removed, error } = await supabase.from("eco_banners").delete().eq("id", data.id).select("image_path").maybeSingle();
  if (error) return { code: databaseCode(error) };
  await removeFiles([removed?.image_path]);
  return done();
}

export async function uploadBannerImage(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { data: current } = await supabase.from("eco_banners").select("image_path").eq("id", data.id).maybeSingle();
  if (!current) return { code: "NOT_FOUND" };
  const uploaded = await upload(form, "banners", 2000);
  if ("code" in uploaded) return uploaded;
  const { error } = await supabase.from("eco_banners").update({ image_path: uploaded.path }).eq("id", data.id);
  await removeFiles([error ? uploaded.path : current.image_path]);
  return error ? { code: databaseCode(error) } : done();
}

// ================================================================ subscribers and enquiries
export async function setSubscriber(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid, status: z.enum(["subscribed", "unsubscribed"], "INVALID_INPUT") }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("eco_newsletter_subscribers").update({ status: data.status }).eq("id", data.id);
  return error ? { code: databaseCode(error) } : done();
}

/** The owner's private note on an enquiry, kept apart from the row the customer can read. Empty removes it. */
export async function saveEnquiryNote(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ id: field.uuid, note: field.optional(2000) }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = data.note
    ? await supabase.from("enquiry_notes").upsert({ enquiry_id: data.id, note: data.note })
    : await supabase.from("enquiry_notes").delete().eq("enquiry_id", data.id);
  return error ? failed(form, databaseCode(error)) : done();
}
