"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { businessSlugs, checkAccess } from "@/lib/access";
import { databaseCode } from "@/lib/database-error";
import { failed, field, parseForm, type FormState } from "@/lib/form";
import { findOrInvite } from "@/lib/invite";
import { takeRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

const done = (): FormState => {
  revalidatePath("/", "layout");
  return { ok: true };
};

const chosenBusinesses = z
  .union([z.string().transform((value) => [value]), z.array(z.string())]).optional()
  .transform((value) => value ?? []).pipe(z.array(z.enum(businessSlugs, "INVALID_INPUT")));

const access = {
  role: z.enum(["ADMIN", "SUPER_ADMIN"], "required"),
  businesses: chosenBusinesses,
  drivers: field.checkbox,
};

/** Creates an administrator. The database refuses this unless the caller is a super admin. */
export async function inviteAdmin(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ ...access, email: field.email, name: field.text(2, 80) }), form);
  if (state) return state;
  const account = await checkAccess("super");
  if (!account) return { code: "NOT_ALLOWED" };
  if (!(await takeRateLimit("invite", 20, 3600, account.id))) return failed(form, "RATE_LIMITED");
  const result = await findOrInvite(data.email, data.name);
  if ("code" in result) return failed(form, result.code);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_admin_account", {
    p_user: result.userId, p_role: data.role, p_is_active: true, p_can_manage_drivers: data.drivers, p_businesses: data.businesses,
  });
  return error ? failed(form, databaseCode(error)) : done();
}

export async function saveAdmin(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ ...access, user: field.uuid, is_active: field.checkbox }), form);
  if (state) return state;
  if (!(await checkAccess("super"))) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_admin_account", {
    p_user: data.user, p_role: data.role, p_is_active: data.is_active, p_can_manage_drivers: data.drivers, p_businesses: data.businesses,
  });
  return error ? failed(form, databaseCode(error)) : done();
}

/** Turns an administrator back into an ordinary customer account. */
export async function removeAdmin(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ user: field.uuid }), form);
  if (state) return state;
  if (!(await checkAccess("super"))) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_admin_account", {
    p_user: data.user, p_role: "CUSTOMER", p_is_active: false, p_can_manage_drivers: false, p_businesses: [],
  });
  return error ? { code: databaseCode(error) } : done();
}

export async function setCustomerStatus(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ user: field.uuid, status: z.enum(["active", "disabled"], "INVALID_INPUT") }), form);
  if (state) return state;
  if (!(await checkAccess("super"))) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_customer_status", { p_user: data.user, p_status: data.status });
  return error ? { code: databaseCode(error) } : done();
}

const settings = z.object({
  phone: field.optionalPhone,
  whatsapp: field.optionalPhone,
  email: field.optionalEmail,
  address_en: field.optional(300),
  address_ta: field.optional(400),
  latitude: field.optionalNumber(-90, 90),
  longitude: field.optionalNumber(-180, 180),
  business_hours_en: field.optional(120),
  business_hours_ta: field.optional(160),
  cash_payment_enabled: field.checkbox,
  cancellation_cutoff_hours: field.whole(0, 720),
  minimum_notice_hours: field.whole(0, 720),
});

export async function saveSettings(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(settings, form);
  if (state) return state;
  if ((data.latitude === null) !== (data.longitude === null)) {
    return { ...failed(form, "CHECK_FIELDS"), errors: { [data.latitude === null ? "latitude" : "longitude"]: "number" } };
  }
  if (!(await checkAccess("super"))) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("company_settings").update(data).eq("id", true);
  return error ? failed(form, databaseCode(error)) : done();
}

const platforms = ["facebook", "instagram", "linkedin", "youtube"] as const;
const url = field.optional(300).refine((value) => !value || /^https:\/\/[^\s]+\.[^\s]+$/.test(value), "url");

export async function saveSocial(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ facebook: url, instagram: url, linkedin: url, youtube: url }), form);
  if (state) return state;
  if (!(await checkAccess("super"))) return { code: "NOT_ALLOWED" };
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
