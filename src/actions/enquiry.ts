"use server";

import { revalidatePath } from "next/cache";
import { getAccount } from "@/lib/auth";
import { databaseCode } from "@/lib/database-error";
import { takeRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

/** Accepts or declines a quotation. The database checks that it belongs to this customer and is still open. */
export async function answerQuotation(enquiryId: string, accept: boolean): Promise<{ ok: true } | { ok: false; code: string }> {
  const account = await getAccount();
  if (account?.profile.status !== "active" || !/^[0-9a-f-]{36}$/.test(String(enquiryId))) return { ok: false, code: "NOT_ALLOWED" };
  if (!(await takeRateLimit("quotation", 10, 600, account.profile.id))) return { ok: false, code: "RATE_LIMITED" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("answer_quotation", { p_enquiry: enquiryId, p_accept: accept === true });
  if (error) return { ok: false, code: databaseCode(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  return { ok: true };
}
