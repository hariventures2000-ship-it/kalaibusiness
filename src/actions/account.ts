"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import sharp from "sharp";
import { redirect } from "@/i18n/navigation";
import { getAccount } from "@/lib/auth";
import { databaseCode } from "@/lib/database-error";
import { isPhone } from "@/lib/enquiry";
import { readText, type FormState } from "@/lib/form";
import { takeRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

async function activeProfile() {
  const account = await getAccount();
  return account?.profile.status === "active" ? account.profile : null;
}

export async function updateProfile(_: FormState, form: FormData): Promise<FormState> {
  const profile = await activeProfile();
  if (!profile) return { code: "NOT_ALLOWED" };
  const values = { name: readText(form, "name", 200), phone: readText(form, "phone", 40), address: readText(form, "address", 400) };
  const language = form.get("language") === "ta" ? "ta" : "en";
  const errors: Record<string, string> = {};
  if (values.name.length < 2 || values.name.length > 80) errors.name = "name";
  if (values.phone && !isPhone(values.phone)) errors.phone = "phone";
  if (values.address.length > 300) errors.address = "address";
  if (Object.keys(errors).length) return { errors, values };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: values.name, phone: values.phone || null, address: values.address || null, preferred_language: language })
    .eq("id", profile.id);
  if (error) return { code: databaseCode(error), values };
  revalidatePath("/[locale]/dashboard", "layout");
  if (language !== (await getLocale())) redirect({ href: "/dashboard/profile", locale: language });
  return { ok: true, values };
}

export async function uploadPhoto(_: FormState, form: FormData): Promise<FormState> {
  const profile = await activeProfile();
  if (!profile) return { code: "NOT_ALLOWED" };
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_PHOTO_BYTES) return { errors: { photo: "file" } };
  if (!(await takeRateLimit("photo", 10, 600, profile.id))) return { code: "RATE_LIMITED" };

  let image: Buffer;
  try {
    // Redrawing the picture proves it is one, and drops hidden data such as the location it was taken.
    const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000 });
    const { format } = await source.metadata();
    if (!["jpeg", "png", "webp"].includes(format ?? "")) return { errors: { photo: "file" } };
    image = await source.rotate().resize(512, 512, { fit: "cover" }).webp({ quality: 82 }).toBuffer();
  } catch {
    return { errors: { photo: "file" } };
  }

  const supabase = await createClient();
  const path = `${profile.id}/${randomUUID()}.webp`;
  const { error } = await supabase.storage.from("avatars").upload(path, image, { contentType: "image/webp" });
  if (error) return { code: databaseCode(error) };
  return replacePhoto(profile, path);
}

export async function removePhoto(): Promise<void> {
  const profile = await activeProfile();
  if (profile?.avatar_path) await replacePhoto(profile, null);
}

async function replacePhoto(profile: { id: string; avatar_path: string | null }, path: string | null): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", profile.id);
  const unused = error ? path : profile.avatar_path;
  if (unused) await supabase.storage.from("avatars").remove([unused]);
  revalidatePath("/[locale]/dashboard", "layout");
  return error ? { code: databaseCode(error) } : { ok: true };
}

export async function markNotificationsRead(): Promise<void> {
  const profile = await activeProfile();
  if (!profile) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", profile.id).is("read_at", null);
  if (error) databaseCode(error);
  revalidatePath("/[locale]/dashboard", "layout");
}

/** Marks one notification as read. Row rules let people change only their own. */
export async function markNotificationRead(id: string): Promise<void> {
  const profile = await activeProfile();
  if (!profile || !/^[0-9a-f-]{36}$/.test(String(id))) return;
  const supabase = await createClient();
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).is("read_at", null);
  if (error) databaseCode(error);
  revalidatePath("/[locale]/dashboard", "layout");
}

/** Which kinds of notification to receive. */
export async function saveNotificationPreferences(_: FormState, form: FormData): Promise<FormState> {
  const profile = await activeProfile();
  if (!profile) return { code: "NOT_ALLOWED" };
  if (!(await takeRateLimit("preferences", 20, 600, profile.id))) return { code: "RATE_LIMITED" };
  const choice = (name: string) => form.get(name) === "on";
  const supabase = await createClient();
  const { error } = await supabase.from("notification_preferences").upsert({
    user_id: profile.id, booking: choice("booking"), payment: choice("payment"), trip: choice("trip"), general: choice("general"),
  });
  if (error) return { code: databaseCode(error) };
  revalidatePath("/[locale]/dashboard", "layout");
  return { ok: true };
}
