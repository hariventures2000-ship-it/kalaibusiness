"use server";

import { revalidatePath } from "next/cache";
import { checkOwner } from "@/lib/access";
import { isUuid } from "@/lib/data";
import type { FormState } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";

/** Marks the signed-in person's own notifications as read. Row rules keep it to their own. */
export async function markAllRead(): Promise<FormState> {
  const account = await checkOwner();
  if (!account) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", account.id).is("read_at", null);
  if (error) return { code: "GENERIC" };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function markRead(_: FormState, form: FormData): Promise<FormState> {
  const account = await checkOwner();
  const id = form.get("id");
  if (!account || !isUuid(id)) return { code: "NOT_ALLOWED" };
  const supabase = await createClient();
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).eq("user_id", account.id);
  if (error) return { code: "GENERIC" };
  revalidatePath("/", "layout");
  return { ok: true };
}
