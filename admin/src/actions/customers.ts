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

/** Corrects a customer's name or phone. Their email, password and role are never changed here. */
export async function saveCustomer(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ user: field.uuid, name: field.text(2, 80), phone: field.optionalPhone }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_customer_details", { p_user: data.user, p_name: data.name, p_phone: data.phone });
  return error ? failed(form, databaseCode(error)) : done();
}

export async function setCustomerStatus(_: FormState, form: FormData): Promise<FormState> {
  const { data, state } = parseForm(z.object({ user: field.uuid, status: z.enum(["active", "disabled"], "INVALID_INPUT") }), form);
  if (state) return state;
  if (!(await checkOwner())) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_customer_status", { p_user: data.user, p_status: data.status });
  return error ? { code: databaseCode(error) } : done();
}
